from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.response import ok
from app.models.cashflow import CashflowCategory
from app.schemas.cashflow import CashflowCategoryPayload, CashflowPayload
from app.services.cashflow_service import CashflowService, serialize_item
from app.services.common import get_default_family

router = APIRouter()


@router.get("/items")
def items(db: Session = Depends(get_db)):
    return ok([serialize_item(row) for row in CashflowService.items(db)])


@router.post("/items")
def create(payload: CashflowPayload, db: Session = Depends(get_db)):
    row = CashflowService.save(db, payload.model_dump())
    db.commit()
    return ok(serialize_item(row))


@router.put("/items/{item_id}")
def update(item_id: int, payload: CashflowPayload, db: Session = Depends(get_db)):
    row = CashflowService.save(db, payload.model_dump(), item_id)
    db.commit()
    return ok(serialize_item(row))


@router.delete("/items/{item_id}")
def end(item_id: int, db: Session = Depends(get_db)):
    row = CashflowService.get(db, item_id)
    row.status = "ended"
    db.commit()
    return ok(True)


@router.get("/categories")
def categories(db: Session = Depends(get_db)):
    return ok([{"id": row.id, "direction": row.direction, "name": row.name, "active": row.active}
               for row in CashflowService.categories(db)])


@router.post("/categories")
def save_category(payload: CashflowCategoryPayload, category_id: int | None = None, db: Session = Depends(get_db)):
    family = get_default_family(db)
    name = payload.name.strip()
    if not name:
        raise AppError(4001, "分类名称不能为空")
    row = db.get(CashflowCategory, category_id) if category_id else None
    if category_id and (not row or row.family_id != family.id):
        raise AppError(4040, "分类不存在")
    duplicate = db.scalar(select(CashflowCategory).where(CashflowCategory.family_id == family.id,
                         CashflowCategory.direction == payload.direction, CashflowCategory.name == name))
    if duplicate and duplicate.id != category_id:
        raise AppError(4090, "同方向分类名称已存在")
    if row and row.direction != payload.direction:
        raise AppError(4001, "已有分类的收支方向不可更改")
    if not row:
        row = CashflowCategory(family_id=family.id, direction=payload.direction, name=name)
        db.add(row)
    row.name, row.active = name, payload.active
    db.commit()
    return ok({"id": row.id, "direction": row.direction, "name": row.name, "active": row.active})


@router.put("/categories/{category_id}")
def update_category(category_id: int, payload: CashflowCategoryPayload, db: Session = Depends(get_db)):
    return save_category(payload, category_id, db)


@router.get("/analytics")
def analytics(member_ids: list[int] = Query(default=[]), grain: str = "month", as_of: date | None = None,
              db: Session = Depends(get_db)):
    return ok(CashflowService.analytics(db, member_ids, grain, as_of))
