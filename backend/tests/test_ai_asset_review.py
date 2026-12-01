from decimal import Decimal

import pytest
from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.exceptions import AppError
from app.models.category import Category
from app.models.holding_item import HoldingItem
from app.services.ai_asset_review import prepare_assets, reconciliation_notes
from app.services.import_batch_service import ImportBatchService as Batch
from app.services.member_service import MemberService


def position(account="A", security="EX:AAA", amount="10", **overrides):
    return dict(dict(member_id=1, type="asset", name=security, account_label=account, security_id=security,
                currency="CNY", amount_original=amount, category_l3_id=5, measurement_kind="position",
                observed_at="2026-10-01", source_file_id=account, evidence_text="synthetic"), **overrides)


def test_security_and_category_are_distinct_and_traceable():
    records = [position(), position("B",amount="20"), position("C",amount="6.25"), position("A","EX:BBB","5")]
    grouped, single = prepare_assets(records,"security",{5:"指数基金"})
    assert grouped["name"] == "EX:AAA" and grouped["amount_original"] == "36.25" and single["name"] == "EX:BBB"
    assert [r["account_label"] for r in grouped["_components"]] == ["A","B","C"]
    category, = prepare_assets(records,"category",{5:"指数基金"})
    assert category["name"] == "指数基金" and category["amount_original"] == "41.25"
    assert category["existing_id"] is None and category["_needs_confirmation"] and not category["account_label"]
    repeated = prepare_assets([position(),position(amount="11")],"security",{5:"指数基金"})
    assert len(repeated) == 2 and all(r["_needs_confirmation"] for r in repeated)
    assert len(prepare_assets([position(security=""),position("B",security="")],"security",{5:"基金"})) == 2
    assert len(prepare_assets([position(), position("B",amount="-2")],"category",{5:"基金"})) == 2


def test_signed_same_currency_reconciliation_never_invents_fx_or_cash():
    total = position(amount="100",measurement_kind="account_total")
    details = [position(amount="110"),position(security="cash",amount="-7",measurement_kind="cash")]
    assert "= -3 CNY" in reconciliation_notes([total,*details])[0]
    assert "无法核对" in reconciliation_notes([total,{**details[0],"currency":"HKD"}])[0]
    assert "无法核对" in reconciliation_notes([total])[0]


def test_transposed_market_value_requires_review_without_silently_repricing():
    row = position(amount="731.50", units="50", unit_price="14.270")
    flagged, = prepare_assets([row],"individual",{})
    assert flagged["_needs_confirmation"] and "不符" in flagged["assumptions"]
    assert flagged["amount_original"] == "731.50"
    rounded, = prepare_assets([position(amount="714", units="50", unit_price="14.27")],"individual",{})
    assert not rounded.get("_needs_confirmation")


def test_individual_conflicts_need_explicit_resolution_and_negatives_keep_sign():
    with SessionLocal() as db:
        member = MemberService.create_member(db,"样本成员")
        leaf = db.scalar(select(Category).where(Category.type=="asset", Category.level==3))
        liability = db.scalar(select(Category).where(Category.type=="liability", Category.level==3))
        raw = position(member_id=member.id,category_l3_id=leaf.id)
        records = [raw,{**raw,"account_label":"B","amount_original":"55"},
                   {**raw,"security_id":None,"name":"负现金","amount_original":"-5","measurement_kind":"cash"}]
        batch = Batch.create(db,"assets","ai",records)
        assert [r["action"] for r in Batch.preview_batch(db,batch)["rows"]] == ["needs_confirmation"]*3
        with pytest.raises(AppError):
            Batch.commit(db,batch,1,[0],"incomplete")
        edits = [{**raw,"name":"A独立账户","force_insert":True,"user_edited":True},
                 {**records[1],"omit":True},{**records[2],"amount_original":"5","evidence_confirmed":True}]
        Batch.revise(db,batch,edits,1)
        assert Batch.preview_batch(db,batch)["rows"][2]["action"] == "needs_confirmation"
        edits[2].update(type="liability",category_l3_id=liability.id)
        Batch.revise(db,batch,edits,2)
        Batch.preview_batch(db,batch)
        assert Batch.commit(db,batch,3,[0,2],"reviewed")["inserted"] == 2
        written = db.scalars(select(HoldingItem).where(HoldingItem.member_id==member.id)).all()
        assert {(p.type,p.amount_original) for p in written} == {("asset",Decimal(10)),("liability",Decimal(5))}


def test_total_and_grouped_details_cannot_both_be_committed():
    with SessionLocal() as db:
        member = MemberService.create_member(db,"测试账户")
        leaf = db.scalar(select(Category).where(Category.type=="asset", Category.level==3))
        rows = [position(account=a,member_id=member.id,category_l3_id=leaf.id) for a in ("A","B")]
        aggregate, = prepare_assets(rows,"security",{leaf.id:leaf.name})
        total = {**rows[0],"security_id":None,"name":"账户净额","measurement_kind":"account_total"}
        batch = Batch.create(db,"assets","ai",[total,aggregate])
        first = Batch.preview_batch(db,batch)["rows"]
        assert [r["action"] for r in first] == ["needs_confirmation"]*2
        Batch.revise(db,batch,[{**total,"coverage_confirmation":first[0]["coverage_token"]},
                              {**aggregate,"evidence_confirmed":True,"force_insert":True}],1)
        assert all(r["action"] == "insert" for r in Batch.preview_batch(db,batch)["rows"])
        from app.api.v1.import_batches import csv_content
        with pytest.raises(AppError,match="总览"):
            csv_content(batch,db,[0,1])
        with pytest.raises(AppError,match="总览"):
            Batch.commit(db,batch,2,[0,1],"double-count")
