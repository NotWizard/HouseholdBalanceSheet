from unittest.mock import patch
from decimal import Decimal
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.models.category import Category
from app.services.holding_service import HoldingService

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.exceptions import AppError
from app.models.ai_import import ImportChange
from app.models.holding_item import HoldingItem
from app.services.cashflow_service import CashflowService
from app.services.import_batch_service import ImportBatchService
from app.services.member_service import MemberService


def test_cashflow_batch_versions_audit_and_idempotence():
    with SessionLocal() as session:
        member = MemberService.create_member(session, "批次测试")
        category = next(row for row in CashflowService.categories(session) if row.direction == "income")
        record = dict(name="工资估算", member_id=member.id, direction="income", category_id=category.id,
                      amount_original="20000", currency="CNY", frequency_unit="month", interval=1)
        batch = ImportBatchService.create(session, "cashflow", "manual", [record])
        preview = ImportBatchService.preview_batch(session, batch)
        assert preview["rows"][0]["action"] == "insert"
        result = ImportBatchService.commit(session, batch, 1, [0], "test-idempotent")
        session.commit()
        assert result["inserted"] == 1
        assert batch.preview["rows"][0]["entity_id"] is not None
        assert ImportBatchService.commit(session, batch, 1, [0], "test-idempotent") == result
        assert len(list(session.scalars(select(ImportChange)))) == 1
        target = CashflowService.items(session)[0]
        updated = ImportBatchService.create(session, "cashflow", "ai", [{**record, "amount_original": "21000"}])
        preview = ImportBatchService.preview_batch(session, updated)
        assert Decimal(preview["rows"][0]["before"]["amount_original"]) == 20000
        target.amount_original = 20500
        session.flush()
        try:
            ImportBatchService.commit(session, updated, 1, [0], "stale-request")
            assert False, "stale preview overwrote the ledger"
        except AppError as error:
            assert error.code == 4090
            session.rollback()


def test_commit_rolls_back_all_selected_changes_on_failure():
    with SessionLocal() as session:
        member = MemberService.create_member(session, "回滚测试")
        category = next(row for row in CashflowService.categories(session) if row.direction == "income")
        records = [dict(name=name, member_id=member.id, direction="income", category_id=category.id,
                        amount_original="100", currency="CNY", frequency_unit="month") for name in ("一", "二")]
        batch = ImportBatchService.create(session, "cashflow", "manual", records)
        ImportBatchService.preview_batch(session, batch)
        session.commit()
        original = CashflowService.save
        count = 0
        def fail_second(*args, **kwargs):
            nonlocal count
            count += 1
            if count == 2:
                raise AppError(4001, "simulated write failure")
            return original(*args, **kwargs)
        with patch.object(CashflowService, "save", side_effect=fail_second):
            try:
                ImportBatchService.commit(session, batch, 1, [0, 1], "rollback-request")
                assert False
            except AppError:
                session.rollback()
        assert not CashflowService.items(session)
        assert not list(session.scalars(select(ImportChange)))


def test_assets_preserve_targets_precision_selection_and_conflicts():
    with SessionLocal() as session:
        member = MemberService.create_member(session, "资产批次")
        leaf = session.scalar(select(Category).where(Category.type == "asset", Category.level == 3))
        middle = session.get(Category,leaf.parent_id)
        record = dict(type="asset",name="储备",member_id=member.id,category_l1_id=middle.parent_id,category_l2_id=middle.id,category_l3_id=leaf.id,currency="CNY",amount_original="100",target_ratio="23")
        target = HoldingService.create_holding(session,dict(record))
        batch = ImportBatchService.create(session,"assets","ai",[{**record,"amount_original":"125","target_ratio":"99"},{**record,"name":"新增储备","amount_original":"80"}])
        preview = ImportBatchService.preview_batch(session,batch)
        assert preview["rows"][0]["after"]["target_ratio"] == "23"
        assert Decimal(preview["rows"][0]["difference"]) == 25
        assert preview["rows"][0]["action"] == "needs_confirmation"
        with pytest.raises(AppError):
            ImportBatchService.commit(session,batch,1,[0],"not-confirmed")
        token = preview["rows"][0]["coverage_token"]
        ImportBatchService.revise(session,batch,[{**batch.records[0],"amount_original":"124","coverage_confirmation":token},batch.records[1]],1)
        assert ImportBatchService.preview_batch(session,batch)["rows"][0]["action"] == "needs_confirmation"
        ImportBatchService.revise(session,batch,[{**batch.records[0],"amount_original":"125","coverage_confirmation":token},batch.records[1]],2)
        preview = ImportBatchService.preview_batch(session,batch)
        assert preview["rows"][0]["action"] == "update"
        result = ImportBatchService.commit(session,batch,3,[0],"selected-only")
        session.commit()
        assert result["updated"] == 1 and result["inserted"] == 0
        assert target.amount_original == Decimal(125) and target.target_ratio == Decimal(23)
        assert len(list(session.scalars(select(HoldingItem).where(HoldingItem.member_id==member.id))))==1
        duplicate = ImportBatchService.create(session,"assets","csv",[record,record])
        assert ImportBatchService.preview_batch(session,duplicate)["rows"][1]["action"]=="error"
        invalid = ImportBatchService.create(session,"assets","csv",[{**record,"amount_original":"1.1234567"}])
        assert ImportBatchService.preview_batch(session,invalid)["rows"][0]["action"]=="error"


def test_account_total_and_details_cannot_double_count():
    with SessionLocal() as session:
        member=MemberService.create_member(session,"重复口径")
        category=next(row for row in CashflowService.categories(session) if row.direction=="income")
        record=dict(name="估算",member_id=member.id,direction="income",category_id=category.id,amount_original="100",currency="CNY",frequency_unit="month",account_label="test",observed_at="2026-10-07")
        batch=ImportBatchService.create(session,"cashflow","ai",[{**record,"measurement_kind":"account_total"},{**record,"name":"明细","measurement_kind":"estimate"}])
        ImportBatchService.preview_batch(session,batch)
        with pytest.raises(AppError,match="总览"):
            ImportBatchService.commit(session,batch,1,[0,1],"no-double-count")


def test_selected_csv_formula_safety_and_unchanged_rows():
    with SessionLocal() as session:
        member=MemberService.create_member(session,"CSV安全")
        category=next(row for row in CashflowService.categories(session) if row.direction=="income")
        record=dict(name="=DANGEROUS()",member_id=member.id,direction="income",category_id=category.id,amount_original="100",currency="CNY",frequency_unit="month")
        batch=ImportBatchService.create(session,"cashflow","csv",[record])
        ImportBatchService.preview_batch(session,batch)
        session.commit()
        response=TestClient(app).post(f"/api/v1/imports/batches/{batch.id}/csv-selection",json={"indexes":[0]})
        assert response.status_code==200 and "'=DANGEROUS()" in response.json()["data"]["content"]
