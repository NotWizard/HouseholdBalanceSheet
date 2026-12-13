"""UI-only grant management and the separately authenticated, local Agent API."""
from collections import defaultdict
from decimal import Decimal
from uuid import UUID, uuid5

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.routing import APIRoute
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.response import ok
from app.core.timezone import business_today
from app.models.ai_import import ImportBatch
from app.models.category import Category
from app.models.fx_rate_daily import FxRateDaily
from app.models.member import Member
from app.schemas.agent import (
    CashflowQuery, CreateConnection, DraftInput, DraftLookup, Empty, HoldingsQuery, MemberQuery,
    UpdateConnectionScope,
)
from app.services import agent_connections as grants
from app.services.ai_asset_review import prepare_assets, reconciliation_notes
from app.services.cashflow_service import CashflowService, serialize_item
from app.services.common import get_default_family, get_scoped_member
from app.services.holding_service import HoldingService
from app.services.import_batch_service import ImportBatchService, asset_record, fingerprint
from app.services.settings_service import SettingsService

management = APIRouter()
tools = APIRouter(prefix="/agent/v1")


class _LocalConnectionAction(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def route(request: Request):
            # Do this before the parent UI-auth dependency and input validation.
            grants.require_local(request)
            if request.headers.get("authorization", "").partition(" ")[0].lower() == "bearer":
                raise HTTPException(401, "Agent 凭据不能管理本机连接")
            try:
                return await handler(request)
            except HTTPException as exc:
                if exc.status_code != 401:
                    raise
                raise HTTPException(403, "仅限已鉴权的本机应用连接") from None

        return route


connection_actions = APIRouter(prefix="/connections", route_class=_LocalConnectionAction)


@connection_actions.post("/default")
def default_connection(db: Session = Depends(get_db)):
    return ok(grants.ensure_default(get_default_family(db)))


@connection_actions.patch("/{grant_id}")
@connection_actions.put("/{grant_id}", include_in_schema=False)  # Existing desktop JSON bridge.
def change_connection_scope(grant_id: str, payload: UpdateConnectionScope, db: Session = Depends(get_db)):
    return ok(grants.update_scope(get_default_family(db), grant_id, payload.scope))


@connection_actions.post("/{grant_id}/verify")
async def verify_connection(grant_id: str, db: Session = Depends(get_db)):
    return ok(await run_in_threadpool(grants.verify_mcp_connection, get_default_family(db), grant_id))


management.include_router(connection_actions)


@management.get("/info")
def connection_info(db: Session = Depends(get_db)):
    return ok(grants.info(get_default_family(db)))


@management.get("/connections")
def connections(request: Request, db: Session = Depends(get_db)):
    grants.require_local(request)
    return ok(grants.list_grants(get_default_family(db)))


@management.post("/connections")
def pair(payload: CreateConnection, request: Request, db: Session = Depends(get_db)):
    grants.require_local(request)
    return ok(grants.new_grant(get_default_family(db), payload.name, payload.scope))


@management.delete("/connections/{grant_id}")
def revoke(grant_id: str, request: Request, db: Session = Depends(get_db)):
    grants.require_local(request)
    grants.revoke(get_default_family(db), grant_id)
    return ok({"revoked":True})


@tools.get("/identity")
def identity(request: Request, connection_id: str = Query(max_length=36),
             challenge: str = Query(pattern=r"^[a-f0-9]{64}$"), db: Session = Depends(get_db)):
    grants.require_local(request, connector=True)
    return ok(grants.challenge_proof(get_default_family(db).ledger_instance_uuid, connection_id, challenge))


def _summary(db, member_id):
    base = SettingsService.get_settings(db).base_currency
    today = business_today(db)
    sums = defaultdict(lambda: [Decimal(0), Decimal(0)])
    totals = [Decimal(0), Decimal(0)]
    for item in HoldingService.list_holdings(db, member_id=member_id):
        i = int(item.type == "liability")
        sums[item.currency][i] += item.amount_original
        totals[i] += item.amount_base
    currencies = []
    for currency, (assets, liabilities) in sorted(sums.items()):
        # Base totals are the persisted valuations used by the app. Quote metadata
        # describes the latest available reference, not a fresh online conversion.
        rate = (
            None
            if currency == base
            else db.scalar(
                select(FxRateDaily)
                .where(
                    FxRateDaily.base_currency == base,
                    FxRateDaily.quote_currency == currency,
                    FxRateDaily.rate_date <= today,
                )
                .order_by(FxRateDaily.rate_date.desc())
                .limit(1)
            )
        )
        currencies.append({"currency":currency, "assets":str(assets), "liabilities":str(liabilities),
                           "net":str(assets-liabilities), "rate": "1" if currency == base else str(rate.rate) if rate else None,
                           "rate_date":today if currency == base else rate.rate_date if rate else None,
                           "estimated":False if currency == base else ((rate.is_estimated or rate.rate_date != today) if rate else None)})
    return {"as_of":today, "base_currency":base, "assets_base":str(totals[0]), "liabilities_base":str(totals[1]),
            "net_base":str(totals[0]-totals[1]), "valuation_basis":"stored_app_balances", "currencies":currencies}


def _catalog(db):
    family = get_default_family(db)
    members = db.scalars(select(Member).where(Member.family_id == family.id).order_by(Member.id))
    return {"members":[{"id":m.id,"name":m.name} for m in members],
            "asset_categories":[{"id":c.id,"name":c.name,"type":c.type,"level":c.level,"parent_id":c.parent_id}
                                for c in db.scalars(select(Category).order_by(Category.id))],
            "cashflow_categories":[{"id":c.id,"name":c.name,"direction":c.direction,"active":c.active} for c in CashflowService.categories(db)]}


def _draft_view(batch):
    result = batch.result or {}
    receipt = {k:result[k] for k in ("import_id","updated","inserted","skipped","selected_indexes","rollovers") if k in result}
    return {"batch_id":batch.id,"revision":batch.revision,"status":batch.status,"domain":batch.domain,
            "review_path":f"/import?batch={batch.id}&domain={batch.domain}","preview":batch.preview,
            "receipt":receipt if batch.status == "committed" else None}


def _owned(db, gid, batch_id):
    batch = ImportBatchService.get(db, batch_id)
    if batch.source != "agent" or (batch.result or {}).get("agent_connection_id") != gid:
        raise AppError(4040, "当前连接不存在此草稿")
    return batch


def _propose(db, grant, args):
    # Deterministic primary key serializes concurrent retries (including restart).
    bid = str(uuid5(UUID(grant["id"]), args.request_id))
    digest = fingerprint(args.model_dump(mode="json"))
    def prior():
        batch = _owned(db, grant["id"], bid)
        if (batch.result or {}).get("proposal_hash") != digest:
            raise AppError(4090, "同一 request_id 不能用于不同提议")
        return _draft_view(batch)
    if db.get(ImportBatch, bid):
        return prior()
    family = get_default_family(db)
    members = {m for m in db.scalars(select(Member.id).where(Member.family_id == family.id))}
    records = [r.model_dump(mode="json", exclude_none=True) for r in args.records]
    selected = {r["member_id"] for r in records}
    if not selected <= members:
        raise AppError(4001, "成员不属于当前账本")
    for r in records:
        r["currency"] = r["currency"].upper()
        r["source_file_id"] = "agent"  # external evidence, not a retained filesystem resource
        if r.get("assumptions"):
            r["_needs_confirmation"] = True
    result = {"agent_connection_id":grant["id"],"agent_name":grant["name"],"proposal_hash":digest,"member_ids":sorted(selected)}
    if args.domain == "assets":
        labels = dict(db.execute(select(Category.id, Category.name).where(Category.level == 3)).all())
        records = prepare_assets(records, args.aggregation, labels)
        result["account_checks"] = reconciliation_notes(records)
    try:
        batch = ImportBatch(id=bid, family_id=family.id, domain=args.domain, source="agent", records=records,
                            filename=grant["name"], result=result)
        db.add(batch)
        db.flush()
    except IntegrityError:
        db.rollback()
        if db.get(ImportBatch, bid):
            return prior()
        raise
    ImportBatchService.preview_batch(db, batch)
    db.commit()
    return _draft_view(batch)


_SCHEMAS = {"status":Empty,"catalog":Empty,"summary":MemberQuery,"holdings":HoldingsQuery,
            "cashflows":CashflowQuery,"create_draft":DraftInput,"draft_status":DraftLookup}


def _dispatch(db, name, args, grant, family):
    if getattr(args,"member_id",None) is not None:
        get_scoped_member(db, args.member_id)
    if name == "status":
        return {"ledger_id":family.ledger_instance_uuid,"ledger_name":family.name,"connection_id":grant["id"],
                "scope":grant["scope"],"version":get_settings().app_version,
                "base_currency":SettingsService.get_settings(db).base_currency}
    if name == "catalog":
        return _catalog(db)
    if name == "summary":
        return _summary(db,args.member_id)
    if name == "holdings":
        all_rows = HoldingService.list_holdings(db,member_id=args.member_id,holding_type=args.type,keyword=args.keyword)
        return {"items":[{**asset_record(r),"amount_base":str(r.amount_base)} for r in all_rows[args.offset:args.offset+args.limit]],
                "total":len(all_rows),"offset":args.offset,"limit":args.limit}
    if name == "cashflows":
        return {**CashflowService.analytics(db, [args.member_id] if args.member_id else [], args.grain, args.as_of),
                "plans":[serialize_item(r) for r in CashflowService.items(db) if not args.member_id or r.member_id == args.member_id]}
    if name == "draft_status":
        return _draft_view(_owned(db, grant["id"], args.batch_id))
    return _propose(db,grant,args)


@tools.post("/{name}")
async def call(name: str, request: Request, db: Session = Depends(get_db)):
    grants.require_local(request, connector=True)
    family = get_default_family(db)
    header = request.headers.get("authorization","")
    grant = grants.authenticate(family.ledger_instance_uuid, header[7:] if header.startswith("Bearer ") else "")
    if name not in _SCHEMAS:
        raise HTTPException(404, "没有此 Agent 操作")
    if name == "create_draft" and grant["scope"] != "draft":
        raise HTTPException(403, "只读连接不能创建草稿")
    if request.headers.get("content-type","").split(";")[0].strip().lower() != "application/json":
        raise HTTPException(415, "Agent 参数须为 JSON 对象")
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw)+len(chunk)>1024*1024:
            raise HTTPException(413, "提议超过 1 MiB，请按账户拆分")
        raw.extend(chunk)
    try:
        args = _SCHEMAS[name].model_validate_json(raw)
    except ValidationError as error:
        # Locations only; never reflect tokens, raw evidence or source text.
        fields = ["/".join(map(str,e["loc"]))[:100] for e in error.errors(include_input=False,include_context=False)[:3]]
        raise HTTPException(422, "Agent 参数不符合契约，请检查："+", ".join(fields)) from error
    def _run_and_mark():
        result_data = _dispatch(db, name, args, grant, family)
        grants.mark_used(family.ledger_instance_uuid, grant["id"])
        return result_data

    data = await run_in_threadpool(_run_and_mark)
    return ok(data)
