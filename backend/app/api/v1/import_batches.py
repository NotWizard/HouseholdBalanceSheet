import csv
from datetime import timedelta
from io import StringIO
from typing import Literal

from fastapi import APIRouter, Depends, Form, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.clock import utc_now_naive
from app.core.exceptions import AppError
from app.core.response import ok
from app.models.ai_import import ImportBatch, ImportChange
from app.services.common import get_default_family
from app.services.ai_asset_review import check_selected_totals
from app.services.import_batch_service import ImportBatchService, batch_json, _context
from app.api.v1.imports import _read_upload_within_limit, MAX_CSV_UPLOAD_BYTES

router = APIRouter()


class BatchPayload(BaseModel):
    domain: Literal["assets", "cashflow"]
    records: list[dict] = Field(min_length=1, max_length=5000)
    filename: str = Field(default="manual", max_length=200)


class RevisionPayload(BaseModel):
    records: list[dict] = Field(min_length=1, max_length=5000)
    revision: int


class CommitPayload(BaseModel):
    revision: int
    indexes: list[int] = Field(min_length=1, max_length=5000)
    idempotency_key: str = Field(min_length=8, max_length=100)


class SelectionPayload(BaseModel):
    indexes: list[int] = Field(min_length=1, max_length=5000)


@router.get("")
def list_batches(source: Literal["csv","ai","manual","agent"] | None = None, pending: bool = False, db: Session = Depends(get_db)):
    # The queue refreshes while an Agent is working. Do not deserialize every
    # batch's evidence and full preview merely to paint the list of titles.
    summary = ("id","domain","source","status","revision","filename","error","result","created_at","updated_at")
    stmt = select(*(getattr(ImportBatch,key) for key in summary)).where(
        ImportBatch.family_id == get_default_family(db).id).order_by(ImportBatch.created_at.desc())
    if source:
        stmt = stmt.where(ImportBatch.source == source)
    if pending:
        stmt = stmt.where(ImportBatch.status.in_(("draft","previewed")), ImportBatch.created_at >= utc_now_naive()-timedelta(days=7))
    else:
        stmt = stmt.limit(100)
    return ok([dict(row) for row in db.execute(stmt).mappings()])


@router.post("")
def create(payload: BatchPayload, db: Session = Depends(get_db)):
    row = ImportBatchService.create(db, payload.domain, "manual", payload.records, payload.filename)
    db.commit()
    return ok(batch_json(row))


@router.post("/csv")
async def upload_csv(file: UploadFile, domain: str = Form("assets"), db: Session = Depends(get_db)):
    content = await _read_upload_within_limit(file, MAX_CSV_UPLOAD_BYTES)
    filename = file.filename or "import.csv"

    def _process() -> dict:
        records = ImportBatchService.csv_records(content)
        row = ImportBatchService.create(db, domain, "csv", records, filename)
        ImportBatchService.preview_batch(db, row)
        db.commit()
        return batch_json(row)

    return ok(await run_in_threadpool(_process))


@router.get("/{batch_id}")
def get(batch_id: str, db: Session = Depends(get_db)):
    return ok(batch_json(ImportBatchService.get(db, batch_id)))


@router.put("/{batch_id}/records")
def revise(batch_id: str, payload: RevisionPayload, db: Session = Depends(get_db)):
    row = ImportBatchService.get(db, batch_id)
    ImportBatchService.revise(db, row, payload.records, payload.revision)
    db.commit()
    return ok(batch_json(row))


@router.post("/{batch_id}/preview")
def preview(batch_id: str, db: Session = Depends(get_db)):
    row = ImportBatchService.get(db, batch_id)
    ImportBatchService.preview_batch(db, row)
    db.commit()
    return ok(batch_json(row))


@router.post("/{batch_id}/commit")
def commit(batch_id: str, payload: CommitPayload, db: Session = Depends(get_db)):
    try:
        result = ImportBatchService.commit(db, ImportBatchService.get(db, batch_id), payload.revision, payload.indexes, payload.idempotency_key)
        db.commit()
        return ok(result)
    except (AppError, IntegrityError, OperationalError) as error:
        db.rollback()
        if isinstance(error, AppError):
            raise
        raise AppError(4090, "批次冲突或账本繁忙，全部变更已回滚，请重新预检") from error


@router.get("/{batch_id}/changes")
def changes(batch_id: str, db: Session = Depends(get_db)):
    ImportBatchService.get(db, batch_id)
    return ok([{"entity_id": row.entity_id, "domain": row.domain, "before": row.before, "after": row.after, "evidence": row.evidence}
               for row in db.scalars(select(ImportChange).where(ImportChange.batch_id == batch_id))])


def csv_content(row: ImportBatch, db: Session, indexes: list[int] | None = None) -> str:
    if not row.preview:
        raise AppError(4001, "请先预检")
    if row.domain == "assets" and row.source in ("ai","agent") and row.status != "committed" and row.preview.get("asset_review_version") != 1:
        raise AppError(4090, "请重新预检，确认资产覆盖范围后再导出")
    indexes_set = set(indexes) if indexes is not None else None
    selected = [item for item in row.preview["rows"] if item["action"] in ("insert", "update", "unchanged") and (indexes_set is None or item["index"] in indexes_set)]
    if any(item.get("rollover") for item in selected):
        raise AppError(4001, "未来生效的替换计划包含两个关联动作，请在应用中确认，不能简化为单行 CSV")
    if row.domain == "assets" and row.source in ("ai","agent"):
        check_selected_totals([row.records[item["index"]] for item in selected])
    records = [{**item["after"], "holding_id" if row.domain == "assets" else "item_id": item.get("entity_id") or ""} for item in selected]
    if indexes is not None and len(records) != len(set(indexes)):
        raise AppError(4001, "导出选择包含无效或待确认行")
    if not records:
        raise AppError(4001, "没有可导出的有效记录")
    family = get_default_family(db)
    _, members, categories, _ = _context(db, row.domain)
    for record in records:
        record["member"] = members[record["member_id"]]
        record["ledger_instance_uuid"] = family.ledger_instance_uuid
        if row.domain == "assets":
            for level in (1, 2, 3):
                record[f"category_l{level}"] = categories[record[f"category_l{level}_id"]].name
        else:
            record["category"] = categories[record["category_id"]].name
    output = StringIO()
    writer = csv.DictWriter(output, fieldnames=list(records[0]))
    writer.writeheader()
    # Spreadsheet applications must not execute names/notes as formulas.
    writer.writerows({key: "'" + value if isinstance(value, str) and value.startswith(("=", "+", "-", "@", "\t", "\r")) else value
                      for key, value in record.items()} for record in records)
    return "\ufeff" + output.getvalue()


@router.get("/{batch_id}/csv")
def export_csv(batch_id: str, db: Session = Depends(get_db)):
    return Response(csv_content(ImportBatchService.get(db, batch_id), db), media_type="text/csv", headers={"Content-Disposition": 'attachment; filename="homefolio-import.csv"'})


@router.post("/{batch_id}/csv-selection")
def export_selected(batch_id: str, payload: SelectionPayload, db: Session = Depends(get_db)):
    return ok({"filename": "homefolio-import.csv", "content": csv_content(ImportBatchService.get(db, batch_id), db, payload.indexes)})
