"""One confirmed records pipeline for CSV and AI. Legacy CSV endpoints remain compatible."""
from collections import Counter, defaultdict
import csv
import hashlib
import json
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from io import StringIO
from uuid import uuid4

from pydantic import ValidationError
from sqlalchemy import insert, select, update
from sqlalchemy.orm import Session

from app.core.clock import utc_now_naive
from app.core.exceptions import AppError
from app.core.timezone import business_today
from app.models.ai_import import ImportBatch, ImportChange
from app.models.category import Category
from app.models.holding_item import HoldingItem
from app.models.member import Member
from app.schemas.cashflow import CashflowPayload
from app.schemas.holding import HoldingCreate
from app.services.cashflow_service import ANNUAL_COUNTS, CashflowService, serialize_item
from app.services.common import get_default_family
from app.services.fx_service import FXService
from app.services.import_service import ImportApplyResult, _create_import_log, _decode_csv_bytes, _record_import_snapshots
from app.services.settings_service import SettingsService
from app.services.ai_asset_review import amount_of, check_selected_totals
from app.utils.fx import convert_to_base_amount


def asset_record(row: HoldingItem) -> dict:
    return {key: format(getattr(row, key).normalize(), "f") if isinstance(getattr(row, key), Decimal) else getattr(row, key)
            for key in ["id", "member_id", "type", "name", "category_l1_id", "category_l2_id", "category_l3_id",
                        "currency", "amount_original", "target_ratio"]} | {"updated_at": row.updated_at.isoformat()}


def fingerprint(value) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False, default=str).encode()).hexdigest()


def _cashflow_impact(before, after):
    def normalized(plan, divisor):
        if plan is None:
            return "0.00"
        if plan["frequency_unit"] == "once":
            return None
        value = Decimal(str(plan["amount_original"])) * ANNUAL_COUNTS[plan["frequency_unit"]] / int(plan.get("interval") or 1) / divisor
        return str(value.quantize(Decimal(".01"), rounding=ROUND_HALF_UP)) if plan.get("status","active") == "active" else "0.00"
    return {grain:{"before":normalized(before,divisor),"after":normalized(after,divisor)}
            for grain,divisor in (("month",12),("week",52))} | {"basis":"original_currency_per_active_period", "before_currency":before and before["currency"], "after_currency":after["currency"]}


def _has_overlapping_successor(plans, target_id, payload):
    start = date.fromisoformat(payload["effective_from"])
    end = date.fromisoformat(payload["effective_to"]) if payload.get("effective_to") else date.max
    return any(p.id != target_id and p.status != "ended"
               and all(getattr(p,k) == payload[k] for k in ("name","member_id","category_id","currency","direction"))
               and (p.effective_to or date.max) >= start and (p.effective_from or date.min) <= end for p in plans)


def _guarded_agent_draft_update(session, row, values):
    changed = session.execute(update(ImportBatch).where(
        ImportBatch.id == row.id, ImportBatch.revision == row.revision,
        ImportBatch.status.in_(("draft","previewed"))).values(**values).execution_options(synchronize_session=False))
    if changed.rowcount != 1:
        raise AppError(4090, "草稿已被更正或提交，请重新打开")
    session.expire(row)


def batch_json(row: ImportBatch) -> dict:
    return {key: getattr(row, key) for key in ["id", "domain", "source", "status", "revision", "records", "preview", "result", "error", "filename"]} | {
        "created_at": row.created_at.isoformat(), "updated_at": row.updated_at.isoformat()}


def _context(session: Session, domain: str):
    family = get_default_family(session)
    members = {row.id: row.name for row in session.scalars(select(Member).where(Member.family_id == family.id))}
    categories = {row.id: row for row in session.scalars(select(Category))} if domain == "assets" else {row.id: row for row in CashflowService.categories(session)}
    holdings = list(session.scalars(select(HoldingItem).where(HoldingItem.family_id == family.id, HoldingItem.is_deleted.is_(False)))) if domain == "assets" else CashflowService.items(session)
    return family, members, categories, holdings


def _build_name_lookups(domain: str, members: dict, categories: dict):
    member_ids_by_name: dict[str, list[int]] = defaultdict(list)
    for mid, mname in members.items():
        member_ids_by_name[mname].append(mid)
    if domain == "assets":
        cat_lookup: dict[tuple, list[int]] = defaultdict(list)
        for row in categories.values():
            cat_lookup[(row.type, row.level, row.parent_id, row.name)].append(row.id)
    else:
        cat_lookup = defaultdict(list)
        for row in categories.values():
            cat_lookup[(row.direction, row.name)].append(row.id)
    return member_ids_by_name, cat_lookup


def _resolve_named_fields(
    raw: dict,
    domain: str,
    members: dict,
    categories: dict,
    *,
    member_ids_by_name: dict[str, list[int]] | None = None,
    cat_lookup: dict[tuple, list[int]] | None = None,
) -> dict:
    data = dict(raw)
    data["name"] = str(data.get("name") or "").strip()
    if not data["name"]:
        raise ValueError("名称不能为空")
    if data.get("currency"):
        data["currency"] = str(data["currency"]).upper()
    if not data.get("member_id") and data.get("member"):
        target_name = str(data["member"]).strip()
        matches = (
            member_ids_by_name.get(target_name, [])
            if member_ids_by_name is not None
            else [key for key, name in members.items() if name == target_name]
        )
        if len(matches) != 1:
            raise ValueError("成员名称不存在或不唯一")
        data["member_id"] = matches[0]
    if domain == "assets" and not data.get("category_l3_id"):
        path, parent = [], None
        ctype = data.get("type")
        for level in (1, 2, 3):
            cname = str(data.get(f"category_l{level}") or "").strip()
            if cat_lookup is not None:
                matched_ids = cat_lookup.get((ctype, level, parent, cname), [])
            else:
                matched_ids = [row.id for row in categories.values() if row.type == ctype and row.level == level
                               and row.parent_id == parent and row.name == cname]
            if len(matched_ids) != 1:
                raise ValueError(f"请选择有效的{level}级资产分类")
            parent = matched_ids[0]
            path.append(parent)
        data.update(dict(zip(["category_l1_id", "category_l2_id", "category_l3_id"], path)))
    elif domain == "assets":
        leaf = categories.get(int(data["category_l3_id"]))
        if not leaf or leaf.level != 3:
            raise ValueError("请选择有效的三级分类")
        middle = categories[leaf.parent_id]
        data.update(category_l1_id=middle.parent_id, category_l2_id=middle.id)
    elif not data.get("category_id"):
        cname = str(data.get("category") or "").strip()
        if cat_lookup is not None:
            matches = cat_lookup.get((data.get("direction"), cname), [])
        else:
            matches = [row.id for row in categories.values() if row.direction == data.get("direction")
                       and row.name == cname]
        if len(matches) != 1:
            raise ValueError("请选择有效的收支分类")
        data["category_id"] = matches[0]
    return data


class ImportBatchService:
    @staticmethod
    def recover_interrupted(session: Session) -> None:
        has_interrupted = session.scalar(
            select(ImportBatch.id).where(ImportBatch.status.in_(["recognizing", "committing"])).limit(1)
        )
        if has_interrupted is None:
            return
        session.execute(update(ImportBatch).where(ImportBatch.status.in_(["recognizing", "committing"]))
                        .values(status="interrupted", error="程序重启中断任务，请重新上传资料；正式账本未自动更新"))

    @staticmethod
    def get(session: Session, batch_id: str) -> ImportBatch:
        row = session.get(ImportBatch, batch_id)
        if not row or row.family_id != get_default_family(session).id:
            raise AppError(4040, "导入批次不存在")
        return row

    @staticmethod
    def create(session: Session, domain: str, source: str, records: list, filename: str = "") -> ImportBatch:
        if domain not in ("assets", "cashflow") or source not in ("csv", "ai", "manual","agent"):
            raise AppError(4001, "导入领域或来源无效")
        if not records or len(records) > 5000 or not all(isinstance(row, dict) for row in records):
            raise AppError(4001, "请提供1至5000条记录")
        if len(json.dumps(records, default=str)) > 8 * 1024 * 1024:
            raise AppError(4001, "草稿内容超过8MB")
        row = ImportBatch(id=str(uuid4()), family_id=get_default_family(session).id, domain=domain,
                          source=source, records=records, filename=filename[:200])
        session.add(row)
        session.flush()
        return row

    @staticmethod
    def csv_records(content: bytes) -> list:
        reader = csv.DictReader(StringIO(_decode_csv_bytes(content)))
        if not reader.fieldnames:
            raise AppError(4001, "CSV为空")
        records = []
        for index, row in enumerate(reader):
            if index >= 5000:
                raise AppError(4001, "单批最多5000条，请拆分文件")
            records.append({str(key).strip(): value.strip() if isinstance(value, str) else value
                            for key, value in row.items() if key is not None})
        return records

    @staticmethod
    def revise(session: Session, row: ImportBatch, records: list, revision: int) -> None:
        if row.status in ("committed", "recognizing") or row.revision != revision:
            raise AppError(4090, "草稿版本已变化或不可编辑，请刷新")
        if not records or len(records) > 5000 or not all(isinstance(item, dict) for item in records):
            raise AppError(4001, "草稿记录无效")
        if len(json.dumps(records)) > 8 * 1024 * 1024:
            raise AppError(4001, "草稿过大")
        if row.source in ("ai","agent") and row.domain == "assets":
            if len(records) != len(row.records):
                raise AppError(4001, "AI草稿须逐行更正或排除，不能替换来源记录")
            for original, edited in zip(row.records, records):
                for field in ("_components", "source_file_id", "account_label", "security_id", "measurement_kind",
                              "observed_at", "evidence_text", "assumptions", "_needs_confirmation"):
                    edited[field] = original.get(field)
                edited["_source_amount"] = original.get("_source_amount", original.get("amount_original"))
                edited["_source_currency"] = original.get("_source_currency", original.get("currency"))
        if row.source == "agent":
            _guarded_agent_draft_update(session, row, {"records":records, "preview":None, "status":"draft","revision":revision+1})
            return
        row.records, row.preview, row.status = records, None, "draft"
        row.revision += 1
        session.flush()

    @staticmethod
    def preview_batch(session: Session, row: ImportBatch) -> dict:
        if row.status in ("recognizing", "committed", "cancelled"):
            raise AppError(4090, "当前批次状态不可预检")
        if row.created_at < utc_now_naive() - timedelta(days=7):
            raise AppError(4090, "草稿已过期，请重新创建导入批次")
        family, members, categories, existing = _context(session, row.domain)
        existing_by_id = {item.id: item for item in existing}
        member_ids_by_name, cat_lookup = _build_name_lookups(row.domain, members, categories)
        dir_attr = "type" if row.domain == "assets" else "direction"
        existing_by_name_key: dict[tuple, list] = defaultdict(list)
        for item in existing:
            existing_by_name_key[(item.name, item.member_id, getattr(item, dir_attr))].append(item)
        base = SettingsService.get_settings(session).base_currency
        on = business_today(session)
        results, seen, rates = [], {}, {}
        ai_assets = row.source in ("ai","agent") and row.domain == "assets"
        previous_preview = row.preview
        for index, original in enumerate(row.records):
            result = {"index": index, "name": str(original.get("name") or ""), "before": None, "after": None,
                      "action": "error", "error": None, "candidates": [], "evidence": {key: original.get(key) for key in ("source_file_id", "evidence_text", "account_label", "assumptions", "measurement_kind", "observed_at", "security_id")}}
            try:
                if ai_assets:
                    result["evidence"].update(source_amount=original.get("_source_amount", original.get("amount_original")),
                                              source_currency=original.get("_source_currency", original.get("currency")))
                    if original.get("_components"):
                        result["evidence"]["components"] = original["_components"]
                    if original.get("omit") is True:
                        result.update(action="needs_confirmation", error="已排除，不参与本次写入")
                        results.append(result)
                        continue
                    if original.get("assumptions") == "分类汇总需人工指定目标行，原明细见证据" and not original.get("_components"):
                        raise ValueError("旧版分类汇总可能沿用首笔证券名称，请重新识别")
                    if (amount_of({"amount_original":original.get("_source_amount", original.get("amount_original"))}) or 0) < 0:
                        if not (original.get("type") == "liability" and original.get("evidence_confirmed") is True and (amount_of(original) or 0) > 0):
                            result.update(action="needs_confirmation", error="来源为负金额，不按正资产写入。可排除；如确属负债，请确认依据、负债分类和正的负债余额。")
                            results.append(result)
                            continue
                if original.get("_error"):
                    raise ValueError(str(original["_error"]))
                data = _resolve_named_fields(
                    original, row.domain, members, categories,
                    member_ids_by_name=member_ids_by_name, cat_lookup=cat_lookup,
                )
                for key in ("member_id", "category_id", "category_l3_id", "interval", "existing_id", "holding_id", "item_id"):
                    if data.get(key) not in (None, ""):
                        data[key] = int(data[key])
                direction = data.get(dir_attr)
                category_key = "category_l3_id" if row.domain == "assets" else "category_id"
                same_name = existing_by_name_key.get((str(data.get("name") or "").strip(), data.get("member_id"), direction), [])
                cur_upper = str(data.get("currency") or "").upper()
                matches = [item for item in same_name if getattr(item, category_key) == data.get(category_key)
                           and item.currency == cur_upper]
                target_id = data.get("existing_id") or data.get("holding_id" if row.domain == "assets" else "item_id")
                confirmed = data.get("match_confirmed") is True or (row.source == "csv" and data.get("ledger_instance_uuid") == family.ledger_instance_uuid)
                target = existing_by_id.get(target_id) if target_id else None
                if target_id and not target:
                    raise ValueError("目标条目不存在于当前账本，请重新匹配")
                if not confirmed:
                    target = matches[0] if len(matches) == 1 else None
                ambiguous = not confirmed and (len(matches) > 1 or (not matches and (same_name or target_id)))
                if row.source == "agent" and not confirmed and target_id and target and target.id != target_id:
                    ambiguous = True
                if ambiguous:
                    result["action"] = "needs_confirmation"
                    result["error"] = "存在同名/不同分类币种候选，请确认目标或明确新增"
                    result["candidates"] = [{"id": item.id, "name": item.name, "currency": item.currency,
                                             "amount_original": str(item.amount_original)} for item in same_name]
                    if target_id and existing_by_id[target_id] not in same_name:
                        item = existing_by_id[target_id]
                        result["candidates"].append({"id": item.id, "name": item.name, "currency": item.currency,
                                                     "amount_original": str(item.amount_original)})
                if original.get("force_insert") is True:
                    target, ambiguous = None, False
                if original.get("_needs_confirmation") and original.get("evidence_confirmed") is not True:
                    result["action"], result["error"], ambiguous = "needs_confirmation", "来源口径/日期/重复信息需人工确认", True
                if ai_assets and original.get("_components") and not (original.get("force_insert") is True or (target_id and confirmed)):
                    result["action"], result["error"], ambiguous = "needs_confirmation", "请核对汇总组成，明确选择目标条目或新增", True
                before = (asset_record(target) if row.domain == "assets" else serialize_item(target)) if target else None
                if target and row.source in ("ai","agent") and not original.get("user_edited"):
                    data = {**before, "amount_original": data.get("amount_original"), "currency": data.get("currency")}
                    if row.domain == "cashflow":
                        data.update({key: original.get(key) if original.get(key) is not None else before[key] for key in ("frequency_unit", "interval")})
                        if row.source == "agent":
                            data.update({key:original[key] for key in ("effective_from","effective_to","one_off_date","note","status") if key in original})
                if target and target.currency != str(data.get("currency")).upper() and not original.get("currency_change_confirmed"):
                    result["action"], result["error"], ambiguous = "needs_confirmation", "币种变化需显式确认", True
                if data.get("member_id") not in members:
                    raise ValueError("成员不属于当前账本")
                if ai_assets and (scope := (row.result or {}).get("member_ids")) and (
                        data.get("member_id") not in scope or (target and target.member_id not in scope)):
                    raise ValueError("目标条目或成员不属于本次资料范围")
                if row.domain == "assets":
                    data["target_ratio"] = data.get("target_ratio") if data.get("target_ratio") not in (None, "") else (target.target_ratio if target else 0)
                    payload = HoldingCreate.model_validate(data).model_dump(mode="json")
                    if not Decimal(str(payload["amount_original"])).is_finite():
                        raise ValueError("金额不是有限数")
                    amount = Decimal(str(payload["amount_original"]))
                    if amount >= Decimal("100000000000000") or amount.as_tuple().exponent < -6:
                        raise ValueError("金额最多14位整数和6位小数")
                    if Decimal(str(payload.get("target_ratio") or 0)) < 0 or Decimal(str(payload.get("target_ratio") or 0)) > 100:
                        raise ValueError("目标占比须为0至100")
                    leaf = categories[payload["category_l3_id"]]
                    if leaf.type != payload["type"]:
                        raise ValueError("资产分类与类型不一致")
                    if ai_assets and ((target and (target.amount_original != amount or target.currency != payload["currency"])) or original.get("measurement_kind") == "account_total"):
                        token = fingerprint([row.id, index, before, *(payload[k] for k in
                                            ("member_id", "type", "category_l3_id", "name", "amount_original", "currency"))])
                        result["coverage_token"] = token
                        if original.get("coverage_confirmation") != token:
                            result["action"], result["error"], ambiguous = "needs_confirmation", "请确认金额是完整余额，且与已有持仓不重复", True
                    if ai_assets and original.get("force_insert") is True and matches:
                        raise ValueError("已有同名同币种条目；分账户新增请先在名称中区分账户")
                    if payload["currency"] not in rates:
                        rate, estimated = FXService.resolve_rate(session, payload["currency"], base, on, allow_refresh=False)
                        rates[payload["currency"]] = {"rate": str(rate), "estimated": estimated}
                else:
                    fields = CashflowPayload.model_fields
                    payload = CashflowPayload.model_validate({key: value for key, value in data.items() if key in fields and value != ""}).model_dump(mode="json")
                    category = categories.get(payload["category_id"])
                    if not category or category.direction != payload["direction"] or (not category.active and (not target or target.category_id != category.id)):
                        raise ValueError("收支分类不匹配或已停用")
                    if row.source == "agent":
                        result["cashflow_impact"] = _cashflow_impact(before, payload)
                        start = payload.get("effective_from")
                        if (target and start and start > on.isoformat()
                                and (not before.get("effective_from") or start > before["effective_from"])):
                            # Keep the existing plan (including today's estimate); only the
                            # successor takes the new rate. Both mutations share one transaction.
                            cutoff = (date.fromisoformat(start)-timedelta(days=1)).isoformat()
                            if _has_overlapping_successor(existing,target.id,payload):
                                raise ValueError("相同计划在新生效区间已有条目，请明确选择该条目")
                            result["rollover"] = {"effective_from":start, "old_effective_to":min(before.get("effective_to") or cutoff,cutoff)}
                key = (row.domain, target.id) if target else (row.domain, direction, payload["member_id"], payload["name"], payload[category_key], payload["currency"])
                if key in seen:
                    msg = "多行指向同一条目。请按标的汇总、按账户区分名称，或明确排除重复行"
                    if ai_assets:
                        results[seen[key]].update(action="needs_confirmation", error=msg)
                        result["action"], result["error"], ambiguous = "needs_confirmation", msg, True
                    else:
                        raise ValueError("本批次重复更新同一目标/新增相同条目，请合并")
                else:
                    seen[key] = index
                result.update(before=before, after=payload, entity_id=target.id if target else None,
                              fingerprint=fingerprint(before) if target else fingerprint(None))
                if not ambiguous:
                    equal = before and all((Decimal(str(before.get(key) or 0)) == Decimal(str(value or 0))) if key in ("amount_original", "target_ratio")
                                           else before.get(key) == value for key, value in payload.items())
                    result["action"] = "unchanged" if equal else "update" if target else "insert"
                    result["error"] = None
                result["difference"] = str(Decimal(str(payload["amount_original"])) - Decimal(str(before["amount_original"]))) if before and before["currency"] == payload["currency"] else None
            except (ValueError, KeyError, TypeError, ValidationError, AppError, ArithmeticError) as error:
                result["action"], result["error"] = "error", error.message if isinstance(error, AppError) else str(error)[:1000]
            results.append(result)
        preview = {"rows": results, "base_currency": base, "as_of": on.isoformat(), "rates": rates,
                       "context": fingerprint({"members": members, "categories": {key: (getattr(value, "direction", getattr(value, "type", "")), value.name, getattr(value, "active", True)) for key, value in categories.items()}, "base": base,
                                               "ledger": family.ledger_instance_uuid})}
        if ai_assets:
            # Different display names can still identify the same instrument.
            # Reviewed, explicitly account-qualified ledger lines may remain separate.
            by_security = {}
            for entry, raw in zip(results, row.records):
                if not raw.get("security_id") or raw.get("omit") is True:
                    continue
                identity = tuple(str(raw.get(key) or "") for key in ("member_id", "type", "security_id", "currency"))
                by_security.setdefault(identity, []).append((entry, raw))
            for group in by_security.values():
                if len(group) > 1:
                    for entry, raw in group:
                        if not (raw.get("user_edited") and (raw.get("match_confirmed") or raw.get("force_insert"))) and entry["action"] != "error":
                            entry.update(action="needs_confirmation", error="同一证券有多笔观察，请按标的汇总或明确区分账户条目")
            matched = {r.get("entity_id") for r in results}
            scope = (row.result or {}).get("member_ids") or {r["member_id"] for r in row.records if isinstance(r.get("member_id"), int)}
            preview.update(asset_review_version=1, unmatched=[f"#{v.id} {v.name} · {v.currency}" for v in existing
                               if v.member_id in scope and v.id not in matched])
        if row.source == "agent":
            next_revision = row.revision + int(previous_preview is not None and previous_preview != preview)
            _guarded_agent_draft_update(session, row, {"preview":preview,"status":"previewed","revision":next_revision})
            return row.preview
        row.preview = preview
        row.status = "previewed"
        session.flush()
        return row.preview

    @staticmethod
    def commit(session: Session, row: ImportBatch, revision: int, indexes: list[int], idempotency_key: str) -> dict:
        if row.status == "committed":
            if row.idempotency_key == idempotency_key:
                return row.result
            raise AppError(4090, "此批次已提交，不可重复导入")
        if row.status != "previewed" or row.revision != revision or not row.preview:
            raise AppError(4090, "请重新预检当前草稿版本")
        if row.created_at < utc_now_naive() - timedelta(days=7):
            raise AppError(4090, "草稿已过期，请重新创建导入批次")
        indexes_set = set(indexes)
        if not indexes or len(indexes_set) != len(indexes):
            raise AppError(4001, "请选择有效行，不可重复选择")
        preview = row.preview
        if row.domain == "assets" and row.source in ("ai","agent") and preview.get("asset_review_version") != 1:
            raise AppError(4090, "请重新预检，确认资产覆盖范围后再提交")
        selected = [item for item in preview["rows"] if item["index"] in indexes_set]
        if len(selected) != len(indexes) or any(item["action"] not in ("insert", "update", "unchanged") for item in selected):
            raise AppError(4001, "所选行仍存在错误/待确认项")
        if row.domain == "assets" and row.source in ("ai","agent"):
            check_selected_totals([row.records[i] for i in indexes])
        else:
            account_counts = Counter(
                (row.records[i].get("account_label"), row.records[i].get("observed_at"))
                for i in indexes
                if row.records[i].get("account_label")
            )
            for index in indexes:
                raw = row.records[index]
                if raw.get("measurement_kind") == "account_total" and raw.get("account_label"):
                    if account_counts[(raw["account_label"], raw.get("observed_at"))] > 1:
                        raise AppError(4001, "同账户总览与明细不可同时提交，请选择一种口径")
        # First write acquires SQLite's writer lock before re-reading entity fingerprints.
        claimed = session.execute(update(ImportBatch).where(ImportBatch.id == row.id, ImportBatch.status == "previewed",
                                  ImportBatch.revision == revision).values(status="committing"))
        if claimed.rowcount != 1:
            raise AppError(4090, "批次已被其他请求提交，请刷新")
        session.expire_all()
        family, members, categories, existing = _context(session, row.domain)
        if row.domain == "assets":
            session.info["_category_by_id"] = dict(categories)
        base = SettingsService.get_settings(session).base_currency
        context = fingerprint({"members": members, "categories": {key: (getattr(value, "direction", getattr(value, "type", "")), value.name, getattr(value, "active", True)) for key, value in categories.items()}, "base": base, "ledger": family.ledger_instance_uuid})
        if context != preview["context"]:
            raise AppError(4090, "成员、分类或基准币已变化，请重新预检")
        existing_by_id = {item.id: item for item in existing}
        field = "category_l3_id" if row.domain == "assets" else "category_id"
        existing_insert_keys = {
            (candidate.name, candidate.member_id, getattr(candidate, field), candidate.currency)
            for candidate in existing
        }
        for item in selected:
            target = existing_by_id.get(item.get("entity_id"))
            before = (asset_record(target) if row.domain == "assets" else serialize_item(target)) if target else None
            if fingerprint(before) != item["fingerprint"]:
                raise AppError(4090, "账本在预检后发生变更，请重新预检")
            if item.get("rollover") and _has_overlapping_successor(existing, target.id, item["after"]):
                raise AppError(4090, "预检后出现重叠的未来计划，请重新预检")
            if item["action"] == "insert":
                payload = item["after"]
                if (payload["name"], payload["member_id"], payload[field], payload["currency"]) in existing_insert_keys:
                    raise AppError(4090, "预检后已新增同名条目，请重新预检")
        inserted = updated = 0
        rollovers = []
        pending_asset_changes: list[tuple[dict, HoldingItem]] = []
        pending_changes: list[dict] = []
        for item in selected:
            if item["action"] == "unchanged":
                continue
            payload, entity_id = item["after"], item.get("entity_id")
            if row.domain == "assets":
                rate = Decimal(preview["rates"][payload["currency"]]["rate"])
                amount_original = Decimal(str(payload["amount_original"]))
                amount_base = convert_to_base_amount(amount_original, rate)
                target_ratio = (
                    Decimal(str(payload["target_ratio"]))
                    if payload["type"] == "asset" and payload.get("target_ratio") is not None
                    else None
                )
                if entity_id:
                    entity = existing_by_id[entity_id]
                    entity.member_id = payload["member_id"]
                    entity.type = payload["type"]
                    entity.name = payload["name"].strip()
                    entity.category_l1_id = payload["category_l1_id"]
                    entity.category_l2_id = payload["category_l2_id"]
                    entity.category_l3_id = payload["category_l3_id"]
                    entity.currency = payload["currency"].upper()
                    entity.amount_original = amount_original
                    entity.amount_base = amount_base
                    entity.target_ratio = target_ratio
                else:
                    entity = HoldingItem(
                        family_id=family.id,
                        member_id=payload["member_id"],
                        type=payload["type"],
                        name=payload["name"].strip(),
                        category_l1_id=payload["category_l1_id"],
                        category_l2_id=payload["category_l2_id"],
                        category_l3_id=payload["category_l3_id"],
                        currency=payload["currency"].upper(),
                        amount_original=amount_original,
                        amount_base=amount_base,
                        target_ratio=target_ratio,
                        source="csv",
                    )
                    session.add(entity)
                pending_asset_changes.append((item, entity))
            else:
                if item.get("rollover"):
                    old = CashflowService.get(session, entity_id)
                    old.effective_to = date.fromisoformat(item["rollover"]["old_effective_to"])
                    session.flush()
                    pending_changes.append({"batch_id": row.id, "domain": row.domain, "entity_id": entity_id, "before": item["before"],
                                            "after": serialize_item(old), "evidence": item["evidence"]})
                    entity = CashflowService.save(session, payload, source=row.source)
                    rollovers.append({"previous_id":entity_id,"successor_id":entity.id,**item["rollover"]})
                    item = dict(item, before=None)
                else:
                    entity = CashflowService.save(session, payload, entity_id, source=row.source)
                after = serialize_item(entity)
                pending_changes.append({"batch_id": row.id, "domain": row.domain, "entity_id": entity.id, "before": item["before"],
                                        "after": after, "evidence": item["evidence"]})
                item["entity_id"] = entity.id
            inserted += item["action"] == "insert"
            updated += item["action"] == "update"
        if pending_asset_changes:
            session.flush()
            for item, entity in pending_asset_changes:
                item["entity_id"] = entity.id
                pending_changes.append({"batch_id": row.id, "domain": row.domain, "entity_id": entity.id,
                                        "before": item["before"], "after": asset_record(entity), "evidence": item["evidence"]})
        if pending_changes:
            session.execute(insert(ImportChange), pending_changes)
            session.flush()
        if row.domain == "assets" and inserted + updated:
            _record_import_snapshots(session, row.filename or "AI/CSV confirmed update")
        log = _create_import_log(session, family_id=family.id, filename=f"{row.domain}/{row.source}: {row.filename}"[:200],
                                apply_result=ImportApplyResult(len(selected), inserted, updated, 0))
        row.idempotency_key, row.status = idempotency_key, "committed"
        row.preview = {**preview, "rows": [dict(item) for item in preview["rows"]]}
        row.result = {**(row.result or {}), "import_id": log.id, "inserted": inserted, "updated": updated, "skipped": len(selected) - inserted - updated,
                      "domain": row.domain, "batch_id": row.id, "selected_indexes": indexes}
        if rollovers:
            row.result = {**row.result, "rollovers":rollovers}
        session.flush()
        return row.result
