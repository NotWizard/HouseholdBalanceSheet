from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.core.timezone import business_today
from app.models.cashflow import CashflowCategory, CashflowItem
from app.models.member import Member
from app.schemas.cashflow import CashflowPayload
from app.services.common import get_default_family, get_scoped_member
from app.services.fx_service import FXService
from app.services.settings_service import SettingsService
from app.utils.fx import convert_to_base_amount
from app.models.fx_rate_daily import FxRateDaily

DEFAULT_CATEGORIES = {
    "income": ["工资", "奖金", "劳务/副业", "经营收入", "租金", "利息/分红", "其他"],
    "expense": ["居住", "餐饮日用", "交通", "教育", "医疗", "保险", "订阅", "税费", "其他"],
}
ANNUAL_COUNTS = {"day": Decimal(365), "week": Decimal(52), "month": Decimal(12), "year": Decimal(1), "once": Decimal(0)}


def serialize_item(row: CashflowItem) -> dict:
    out: dict = {}
    for key in ("id", "member_id", "category_id", "direction", "name", "currency", "amount_original",
                "frequency_unit", "interval", "effective_from", "effective_to", "one_off_date", "status", "note", "source", "updated_at"):
        val = getattr(row, key)
        if isinstance(val, date):
            out[key] = val.isoformat()
        elif isinstance(val, Decimal):
            out[key] = format(val.normalize(), "f")
        else:
            out[key] = val
    return out


class CashflowService:
    @staticmethod
    def categories(session: Session) -> list[CashflowCategory]:
        family = get_default_family(session)
        return list(session.scalars(select(CashflowCategory).where(CashflowCategory.family_id == family.id).order_by(CashflowCategory.id)))

    @staticmethod
    def seed_categories(session: Session) -> None:
        family = get_default_family(session)
        existing = {(row.direction, row.name) for row in CashflowService.categories(session)}
        if existing:
            return
        for direction, names in DEFAULT_CATEGORIES.items():
            for name in names:
                if (direction, name) not in existing:
                    session.add(CashflowCategory(family_id=family.id, direction=direction, name=name))
        session.flush()

    @staticmethod
    def items(session: Session) -> list[CashflowItem]:
        return list(session.scalars(select(CashflowItem).where(CashflowItem.family_id == get_default_family(session).id)
                                   .order_by(CashflowItem.updated_at.desc(), CashflowItem.id.desc())))

    @staticmethod
    def get(session: Session, item_id: int) -> CashflowItem:
        row = session.get(CashflowItem, item_id)
        if not row or row.family_id != get_default_family(session).id:
            raise AppError(4040, "收支项目不存在")
        return row

    @staticmethod
    def save(session: Session, payload: dict, item_id: int | None = None, source: str = "manual") -> CashflowItem:
        data = CashflowPayload.model_validate(payload).model_dump()
        member = get_scoped_member(session, data["member_id"])
        category = session.get(CashflowCategory, data["category_id"])
        row = CashflowService.get(session, item_id) if item_id else None
        if not category or category.family_id != member.family_id or category.direction != data["direction"]:
            raise AppError(4001, "收支分类与成员/方向不匹配")
        if not category.active and (not row or row.category_id != category.id):
            raise AppError(4001, "分类已停用，请选择可用分类")
        if not row:
            row = CashflowItem(family_id=member.family_id, source=source)
            session.add(row)
        for key, value in data.items():
            setattr(row, key, value)
        row.source = source
        session.flush()
        return row

    @staticmethod
    def analytics(session: Session, member_ids: list[int], grain: str, as_of: date | None = None) -> dict:
        if grain not in ("month", "week"):
            raise AppError(4001, "均摊维度只能是月或周")
        family = get_default_family(session)
        members = {row.id: row.name for row in session.scalars(select(Member).where(Member.family_id == family.id))}
        if any(member not in members for member in member_ids):
            raise AppError(4001, "成员不属于当前账本")
        selected = set(member_ids or members)
        on = as_of or business_today(session)
        base = SettingsService.get_settings(session).base_currency.upper()
        divisor = Decimal(12 if grain == "month" else 52)
        income = expense = Decimal(0)
        rows, one_off, missing = [], [], []
        rates: dict[str, dict] = {}
        rate_decimals: dict[str, Decimal] = {}
        categories = {row.id: row.name for row in CashflowService.categories(session)}
        breakdown: dict[tuple[str, str], Decimal] = {}
        member_totals = {mid: {"member_id": mid, "name": members[mid], "income": Decimal(0), "expense": Decimal(0)} for mid in selected}

        active_items = (
            list(
                session.scalars(
                    select(CashflowItem)
                    .where(
                        CashflowItem.family_id == family.id,
                        CashflowItem.status == "active",
                        CashflowItem.member_id.in_(selected),
                    )
                    .order_by(CashflowItem.updated_at.desc(), CashflowItem.id.desc())
                )
            )
            if selected
            else []
        )

        for row in active_items:
            if (row.effective_from and row.effective_from > on) or (row.effective_to and row.effective_to < on):
                continue
            if row.frequency_unit == "once":
                one_off.append(serialize_item(row))
                continue
            cur = row.currency.upper()
            try:
                if cur not in rates:
                    if cur == base:
                        rate_decimals[cur] = Decimal("1")
                        rates[cur] = {"rate": "1", "estimated": False, "date": on.isoformat(), "provider": "identity"}
                    else:
                        rate_row = session.scalar(
                            select(FxRateDaily)
                            .where(
                                FxRateDaily.base_currency == base,
                                FxRateDaily.quote_currency == cur,
                                FxRateDaily.rate_date <= on,
                            )
                            .order_by(FxRateDaily.rate_date.desc())
                            .limit(1)
                        )
                        if rate_row is None:
                            rate, estimated = FXService.resolve_rate_for_pair(
                                session, quote_currency=cur, base_currency=base, as_of=on, allow_refresh=False
                            )
                            rate_decimals[cur] = rate
                            rates[cur] = {"rate": str(rate), "estimated": estimated, "date": on.isoformat(), "provider": "identity"}
                        else:
                            rate_val = Decimal(str(rate_row.rate))
                            estimated = bool(rate_row.is_estimated or rate_row.rate_date < on)
                            rate_decimals[cur] = rate_val
                            rates[cur] = {
                                "rate": str(rate_val),
                                "estimated": estimated,
                                "date": rate_row.rate_date.isoformat(),
                                "provider": rate_row.provider,
                            }
                rate = rate_decimals[cur]
            except AppError:
                missing.append(serialize_item(row))
                continue
            value = convert_to_base_amount(row.amount_original * ANNUAL_COUNTS[row.frequency_unit] / Decimal(row.interval) / divisor, rate)
            if row.direction == "income":
                income += value
            else:
                expense += value
            cat_name = categories[row.category_id]
            breakdown[(row.direction, cat_name)] = breakdown.get((row.direction, cat_name), Decimal(0)) + value
            member_totals[row.member_id][row.direction] += value
            rows.append({**serialize_item(row), "normalized_amount": str(value), "member_name": members[row.member_id],
                         "category_name": cat_name})
        balance = income - expense
        return {"base_currency": base, "grain": grain, "as_of": on.isoformat(), "rates": rates,
                "income": str(income), "expense": str(expense), "balance": str(balance),
                "surplus_rate": str(balance / income * 100) if income else None,
                "items": rows, "one_off": one_off, "unconverted": missing,
                "breakdown": [{"direction": d, "name": n, "amount": str(v)} for (d, n), v in breakdown.items()],
                "members": [{**v, "income": str(v["income"]), "expense": str(v["expense"]),
                             "balance": str(v["income"] - v["expense"])} for v in member_totals.values()]}
