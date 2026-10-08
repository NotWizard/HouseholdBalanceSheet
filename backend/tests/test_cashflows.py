from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.database import SessionLocal
from app.main import app
from app.models.member import Member
from app.services.cashflow_service import CashflowService
from app.services.member_service import MemberService
from app.models.fx_rate_daily import FxRateDaily
from app.core.timezone import business_today

client = TestClient(app)


def test_estimates_frequency_member_and_single_item():
    with SessionLocal() as session:
        member = MemberService.create_member(session, "现金流测试成员")
        categories = CashflowService.categories(session)
        income = next(row for row in categories if row.direction == "income")
        expense = next(row for row in categories if row.direction == "expense")
        for amount, unit, interval, direction, category in [(20000, "month", 1, "income", income),
                (1200, "month", 3, "expense", expense), (24000, "year", 1, "income", income)]:
            CashflowService.save(session, dict(member_id=member.id, category_id=category.id, direction=direction,
                name=f"{amount}-{unit}", amount_original=amount, currency="CNY", frequency_unit=unit, interval=interval))
        month = CashflowService.analytics(session, [member.id], "month")
        week = CashflowService.analytics(session, [member.id], "week")
        assert Decimal(month["income"]) == Decimal(22000)
        assert Decimal(month["expense"]) == Decimal(400)
        assert Decimal(week["income"]).quantize(Decimal(".01")) == (Decimal(264000) / 52).quantize(Decimal(".01"))
        assert Decimal(week["expense"]).quantize(Decimal(".01")) == (Decimal(4800) / 52).quantize(Decimal(".01"))
        assert client.delete(f"/api/v1/members/{member.id}").status_code == 400


def test_cashflow_rejects_zero_invalid_dates_and_wrong_category():
    with SessionLocal() as session:
        member = MemberService.create_member(session, "现金流校验成员")
        session.commit()
        category = next(row for row in CashflowService.categories(session) if row.direction == "expense")
        payload = dict(member_id=member.id, category_id=category.id, direction="income", name="工资", amount_original=100,
                       currency="CNY", frequency_unit="month")
    assert client.post("/api/v1/cashflows/items", json=payload).status_code == 400
    assert client.post("/api/v1/cashflows/items", json={**payload, "amount_original": 0}).status_code == 422
    assert client.post("/api/v1/cashflows/items", json={**payload, "frequency_unit": "once"}).status_code == 422
    assert client.post("/api/v1/cashflows/items", json={**payload, "name": "  "}).status_code == 422


def test_fx_divides_and_once_paused_missing_fx_are_not_averaged():
    with SessionLocal() as session:
        member = MemberService.create_member(session, "折算测试")
        category = next(row for row in CashflowService.categories(session) if row.direction == "income")
        session.add(FxRateDaily(rate_date=business_today(session), base_currency="CNY", quote_currency="USD", rate=Decimal("0.25"), provider="test"))
        payload = dict(member_id=member.id, category_id=category.id, direction="income", name="美元工资", amount_original="100", currency="USD", frequency_unit="month")
        CashflowService.save(session, payload)
        CashflowService.save(session, {**payload,"name":"单次","frequency_unit":"once","one_off_date":business_today(session).isoformat()})
        CashflowService.save(session, {**payload,"name":"暂停","status":"paused"})
        CashflowService.save(session, {**payload,"name":"无汇率","currency":"ZZZ"})
        data = CashflowService.analytics(session,[member.id],"month")
        assert Decimal(data["income"]) == 400
        assert len(data["one_off"]) == 1 and len(data["unconverted"]) == 1 and len(data["items"]) == 1
