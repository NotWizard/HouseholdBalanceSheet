"""Local delegated API tests. All tokens, ledgers and transactions are disposable."""
from datetime import date, timedelta
from decimal import Decimal
import hashlib
import hmac
import io
import json
import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.main import app
from app.models.ai_import import ImportChange
from app.models.category import Category
from app.services import agent_connections as grants
from app.services.cashflow_service import CashflowService
from app.services.holding_service import HoldingService
from app.services.member_service import MemberService


@pytest.fixture()
def local(monkeypatch, tmp_path):
    settings = get_settings()
    for key, value in {"storage_dir":str(tmp_path/"ledger"), "agent_profile_dir":str(tmp_path/"client-profiles"),
                       "require_auth":True, "api_token":"unit-ui-only", "app_host":"127.0.0.1",
                       "app_port":47832, "app_env":"desktop"}.items():
        monkeypatch.setattr(settings, key, value)
    return TestClient(app, base_url="http://127.0.0.1:47832", client=("127.0.0.1",40404))


UI = {"X-HBS-Token":"unit-ui-only"}
MANAGE = "/api/v1/agent/connections"


def paired(local, scope="draft", name="测试助手"):
    response = local.post(MANAGE, json={"name":name,"scope":scope},headers=UI)
    assert response.is_success, response.text
    row = response.json()["data"]
    path = Path(row["profile_path"])
    if os.name != "nt":
        assert path.stat().st_mode & 0o077 == 0 and path.parent.stat().st_mode & 0o077 == 0
    profile = json.loads(path.read_text())
    assert profile["token"] not in response.text
    return row,profile,{"Authorization":"Bearer "+profile["token"]}


def invoke(client, headers, name, args=None):
    return client.post("/agent/v1/"+name,headers=headers,json=args or {})


def test_pair_revoke_and_identity_separate_from_app_token(local, monkeypatch):
    row,p,agent = paired(local, "read")
    assert (Path(row["skill_path"])/"SKILL.md").is_file() and Path(row["guide_path"]).is_file()
    with monkeypatch.context() as m:
        m.setattr(sys,"frozen",True,raising=False)
        frozen_info=local.get("/api/v1/agent/info",headers=UI).json()["data"]
        exe=Path(frozen_info["connector_command"])
        assert Path(frozen_info["skill_path"]) == exe.parent/"skills/homefolio"
        assert Path(frozen_info["guide_path"]) == exe.parent/"Agent-Quickstart.md"
        assert frozen_info["connector_args_prefix"] == []
    assert invoke(local,agent,"status").json()["data"]["scope"] == "read"
    assert local.post(MANAGE,json={"name":"x","scope":"draft"},headers=agent).status_code == 401
    assert local.get("/api/v1/members",headers=agent).status_code == 401
    assert invoke(local,UI,"status").status_code == 401
    assert invoke(local,agent,"create_draft").status_code == 403
    assert invoke(local,agent,"commit").status_code == 404
    assert invoke(local,{**agent,"Origin":"https://example.invalid"},"status").status_code == 403
    assert invoke(local,agent,"summary",{"unlisted":True}).status_code == 422
    assert local.post("/agent/v1/status",headers={**agent,"Content-Type":"application/json"},content=b" "*1048577).status_code==413
    probe = {"connection_id":row["id"],"challenge":"ab"*32}
    identity = local.get("/agent/v1/identity",params=probe).json()["data"]
    assert identity["ledger_id"] == row["ledger_id"]
    assert identity["proof"] == hmac.new(p["token"].encode(),probe["challenge"].encode(),hashlib.sha256).hexdigest()
    assert local.get(MANAGE,headers=UI).json()["data"][0]["last_used_at"]
    # Editing the client's own descriptor must not elevate its server-side scope.
    Path(row["profile_path"]).write_text(json.dumps({**p,"scope":"draft"}))
    assert invoke(local,agent,"create_draft").status_code == 403
    with monkeypatch.context() as m:
        m.setattr(get_settings(),"app_port",47833)
        grants.refresh_origins()
        refreshed = json.loads(Path(row["profile_path"]).read_text())
        assert refreshed["origin"] == "http://127.0.0.1:47833" and refreshed["scope"] == "read"
    with monkeypatch.context() as m:
        m.setattr(get_settings(),"storage_dir",str(Path(get_settings().storage_dir).with_name("copy")))
        assert invoke(local,agent,"status").status_code == 401
        assert local.get("/agent/v1/identity",params=probe).status_code == 401
    assert local.delete(MANAGE+"/"+row["id"],headers=UI).is_success
    assert not Path(row["profile_path"]).exists()
    assert invoke(local,agent,"status").status_code == 401
    assert local.get("/agent/v1/identity",params=probe).status_code == 401
    monkeypatch.setattr(get_settings(),"require_auth",False)
    assert local.get("/api/v1/agent/info").json()["data"]["available"] is False
    assert local.post(MANAGE,json={"name":"bad","scope":"draft"}).status_code==403


def test_info_discovers_official_skills_in_dev_and_frozen(local, monkeypatch, tmp_path):
    def info():
        response = local.get("/api/v1/agent/info", headers=UI)
        assert response.is_success
        return response.json()["data"]

    dev = info()
    official = Path(dev["skill_path"])
    assert Path(dev["skills_root"]) == official.parent
    assert any(skill["name"] == "homefolio" and skill["path"] == str(official)
               and "现金流" in skill["description"] for skill in dev["skills"])
    assert Path(dev["guide_path"]).is_file()

    packaged = tmp_path / "packaged"
    root = packaged / "skills"
    for name, text in (
        ("future", '---\nname: "another-skill"\ndescription: >-\n  第一行\n  第二行\n---\n'),
        ("homefolio", (official / "SKILL.md").read_text(encoding="utf-8")),
        ("no-frontmatter", "# 回退标题\n\n正文"),
    ):
        folder = root / name
        folder.mkdir(parents=True)
        (folder / "SKILL.md").write_text(text, encoding="utf-8")
    (root / "not-a-skill").mkdir()
    (root / "future" / "nested").mkdir()
    (root / "future" / "nested" / "SKILL.md").write_text("# 不应递归", encoding="utf-8")
    if os.name != "nt":
        (root / "linked").symlink_to(official, target_is_directory=True)
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "executable", str(packaged / "hbs-backend"))
    frozen = info()
    assert Path(frozen["skill_path"]) == root / "homefolio"
    assert Path(frozen["guide_path"]) == packaged / "Agent-Quickstart.md"
    assert Path(frozen["skills_root"]) == root
    assert frozen["connector_args_prefix"] == []
    assert [skill["name"] for skill in frozen["skills"]] == ["another-skill", "homefolio", "no-frontmatter"]
    assert frozen["skills"][0]["description"] == "第一行 第二行"
    assert frozen["skills"][2]["description"] == "回退标题"


def test_default_connection_is_ui_only_and_idempotent(local):
    route = MANAGE + "/default"
    assert local.get(MANAGE, headers=UI).json()["data"] == []
    assert not Path(get_settings().agent_profile_dir).exists()
    assert local.post(route).status_code == 403
    assert local.post(route, headers={**UI, "Origin": "https://example.invalid"}).status_code == 403
    remote = TestClient(app, base_url=str(local.base_url), client=("192.0.2.1", 40404))
    try:
        assert remote.post(route, headers=UI).status_code == 403
    finally:
        remote.close()
    assert local.get(MANAGE, headers=UI).json()["data"] == []
    first = local.post(route, headers=UI)
    assert first.is_success
    row = first.json()["data"]
    assert (row["name"], row["scope"], row["last_used_at"]) == ("默认本机接入", "draft", None)
    path = Path(row["profile_path"])
    token = json.loads(path.read_text())["token"]
    assert token not in first.text and "sqlite" not in first.text
    authority, _ = grants._paths(row["ledger_id"], row["id"])
    assert grants._read(authority)["is_default"] is True
    assert local.post(route, headers={"Authorization": "Bearer " + token}).status_code == 401
    assert local.post(route, headers={**UI, "Authorization": "Bearer " + token}).status_code == 401
    assert local.post(route, headers=UI).json()["data"] == row
    assert local.get(MANAGE, headers=UI).json()["data"] == [row]
    other, _, _ = paired(local, "read")
    assert local.post(route, headers=UI).json()["data"] == row
    assert local.get(MANAGE, headers=UI).json()["data"] == [row, other]
    assert local.delete(MANAGE + "/" + row["id"], headers=UI).is_success
    assert local.post(route, headers=UI).json()["data"] == other


def test_update_scope_preserves_profile_and_immediately_changes_authority(local):
    record = seed_asset()
    row, profile, agent = paired(local, "read")
    route = MANAGE + "/" + row["id"]
    path = Path(row["profile_path"])
    request = {"request_id": "scope-switch-test", "domain": "assets", "records": [record]}
    assert local.patch(route, headers=agent, json={"scope": "draft"}).status_code == 401
    assert local.patch(route, json={"scope": "draft"}).status_code == 403
    assert local.patch(route, headers=UI, json={"scope": "write"}).status_code == 422
    assert invoke(local, agent, "create_draft", request).status_code == 403
    for method, scope, allowed in (("PATCH", "draft", True), ("PUT", "read", False)):
        response = local.request(method, route, headers=UI, json={"scope": scope})
        assert response.is_success
        updated = response.json()["data"]
        assert updated["id"] == row["id"] and updated["profile_path"] == str(path) and updated["scope"] == scope
        assert json.loads(path.read_text()) == {**profile, "scope": scope}
        assert profile["token"] not in response.text
        assert invoke(local, agent, "create_draft", request).status_code == (200 if allowed else 403)
    path.write_text(json.dumps({**profile, "scope": "draft"}))
    assert invoke(local, agent, "create_draft", request).status_code == 403
    path.write_text(json.dumps({**profile, "ledger_id": "wrong-ledger"}))
    assert local.patch(route, headers=UI, json={"scope": "draft"}).status_code == 404
    path.unlink()
    assert local.patch(route, headers=UI, json={"scope": "draft"}).status_code == 404
    assert local.patch(MANAGE + "/bad-id", headers=UI, json={"scope": "draft"}).status_code == 404


def test_scope_write_failure_leaves_old_authority_and_profile(local, monkeypatch):
    row, profile, agent = paired(local, "read")
    authority, path = grants._paths(row["ledger_id"], row["id"])
    write = grants._write

    def fail_authority(file, data):
        if file == authority:
            raise OSError(profile["token"])
        write(file, data)

    monkeypatch.setattr(grants, "_write", fail_authority)
    response = local.patch(MANAGE + "/" + row["id"], headers=UI, json={"scope": "draft"})
    assert response.status_code == 500 and profile["token"] not in response.text
    assert json.loads(path.read_text()) == profile
    assert invoke(local, agent, "create_draft").status_code == 403


def test_verify_real_mcp_without_marking_usage(local):
    row, profile, agent = paired(local, "draft")
    route = MANAGE + "/" + row["id"]
    assert local.post(route + "/verify", headers=agent).status_code == 401
    assert local.post(route + "/verify").status_code == 403

    def verify(scope, draft_count, last_used_at):
        response = local.post(route + "/verify", headers=UI)
        assert response.is_success
        assert profile["token"] not in response.text and row["profile_path"] not in response.text
        assert response.json()["data"] == {
            "ok": True, "server_name": "homefolio", "tool_count": 6 + draft_count,
            "read_count": 6, "draft_count": draft_count, "scope": scope, "ledger_name": row["ledger_name"],
            "last_used_at": last_used_at, "detail": None,
        }
        assert local.get(MANAGE, headers=UI).json()["data"][0]["last_used_at"] == last_used_at

    verify("draft", 1, None)
    assert invoke(local, agent, "status").is_success
    last_used_at = local.get(MANAGE, headers=UI).json()["data"][0]["last_used_at"]
    assert last_used_at
    assert local.patch(route, headers=UI, json={"scope": "read"}).is_success
    verify("read", 0, last_used_at)
    assert local.delete(route, headers=UI).is_success
    assert local.post(route + "/verify", headers=UI).status_code == 404


def test_verify_failure_does_not_echo_subprocess_output(local, monkeypatch):
    row, profile, _ = paired(local, "read")

    def timeout(_command, **kwargs):
        assert kwargs["timeout"] == 5
        assert [json.loads(line)["method"] for line in kwargs["input"].splitlines()] == ["initialize", "tools/list"]
        raise subprocess.TimeoutExpired("homefolio", 5, output=profile["token"], stderr=row["profile_path"])

    monkeypatch.setattr(grants.subprocess, "run", timeout)
    response = local.post(MANAGE + "/" + row["id"] + "/verify", headers=UI)
    assert response.is_success
    result = response.json()["data"]
    assert result["ok"] is False and result["detail"] == "本机 MCP 检测超时，请稍后重试。"
    assert result["tool_count"] == result["draft_count"] == result["read_count"] == 0
    assert result["last_used_at"] is None
    assert profile["token"] not in response.text and row["profile_path"] not in response.text


def seed_asset():
    with SessionLocal() as db:
        member = MemberService.create_member(db,"导入样本")
        leaf = db.scalar(select(Category).where(Category.type == "asset",Category.level==3))
        middle = db.get(Category,leaf.parent_id)
        h = HoldingService.create_holding(db, dict(name="现金样本", type="asset", member_id=member.id,
            category_l1_id=middle.parent_id, category_l2_id=middle.id, category_l3_id=leaf.id,
            currency="CNY",target_ratio=20,amount_original=150))
        record = dict(name=h.name, member_id=member.id,type=h.type,category_l3_id=leaf.id,currency="CNY",
                      amount_original="70.50", evidence_text="人工核对账户余额",measurement_kind="cash")
        db.commit()
        return record


def test_existing_balance_only_changes_after_ui_confirmation_and_receipt(local):
    r = seed_asset()
    _,p,client = paired(local)
    other = paired(local)[2]
    args = {"domain":"assets","records":[r],"request_id":"same-request-01"}
    for key in ("match_confirmed","coverage_confirmation","force_insert","user_edited","evidence_confirmed","_components","source"):
        assert invoke(local,client,"create_draft",{**args,"records":[{**r,key:True}]}).status_code==422
    assert invoke(local,client,"create_draft",{**args,"domain":"cashflow"}).status_code==422
    resp = invoke(local,client,"create_draft",args)
    assert resp.is_success,resp.text
    d = resp.json()["data"]; bid = d["batch_id"]; path=f"/api/v1/imports/batches/{bid}"
    query = {"member_id":r["member_id"]}
    assert invoke(local,client,"summary",query).json()["data"]["assets_base"].startswith("150")
    assert d["preview"]["rows"][0]["action"] == "needs_confirmation"
    assert invoke(local,client,"create_draft",args).json()["data"]["batch_id"]==bid
    assert invoke(local,client,"create_draft",{**args,"records":[{**r,"amount_original":"71"}]}).status_code==409
    assert invoke(local,other,"draft_status",{"batch_id":bid}).status_code==404
    assert local.get("/api/v1/imports/batches?source=agent&pending=true",headers=UI).json()["data"][0]["id"]==bid
    submit = {"revision":d["revision"],"indexes":[0],"idempotency_key":"ui-commit-id"}
    assert local.post(path+"/commit",json=submit,headers=client).status_code==401
    assert not local.post(path+"/commit",json=submit,headers=UI).is_success
    records = local.get(path,headers=UI).json()["data"]["records"]
    records[0]["coverage_confirmation"]=d["preview"]["rows"][0]["coverage_token"]
    revised=local.put(path+"/records",headers=UI,json={"revision":1,"records":records}).json()["data"]
    checked=local.post(path+"/preview",headers=UI).json()["data"]
    submit["revision"]=revised["revision"]
    assert checked["preview"]["rows"][0]["action"]=="update"
    assert local.post(path+"/commit",json=submit,headers=UI).is_success
    assert local.post(path+"/commit",json=submit,headers=UI).is_success
    assert invoke(local,client,"draft_status",{"batch_id":bid}).json()["data"]["receipt"]["updated"]==1
    assert local.get("/api/v1/imports/batches?source=agent&pending=true",headers=UI).json()["data"]==[]
    with SessionLocal() as db:
        assert len(db.scalars(select(ImportChange).where(ImportChange.batch_id==bid)).all())==1
    row=invoke(local,client,"holdings",query).json()["data"]["items"][0]
    assert row["amount_original"] == "70.5" and row["target_ratio"] == "20"
    exported=local.post("/api/v1/migration/export",headers=UI)
    assert exported.is_success,exported.text[:100] if not exported.is_success else ""
    with ZipFile(io.BytesIO(exported.content)) as archive:
        for filename in archive.namelist():
            assert not filename.startswith(("grants","profiles"))
            assert p["token"].encode() not in archive.read(filename)
    # Migrated history is portable, permission to read its destination is not.
    restored=local.post("/api/v1/migration/import",headers=UI,files={"file":("copy.zip",exported.content,"application/zip")})
    assert restored.is_success,restored.text
    assert invoke(local,client,"status").status_code==401


def test_asset_proposal_runs_evidence_guards_under_agent_source(local):
    record=seed_asset()
    agent=paired(local)[2]
    def preview(suffix, records, **options):
        response=invoke(local,agent,"create_draft",{"request_id":"verify-"+suffix,"domain":"assets","records":records,**options})
        assert response.is_success,response.text
        return response.json()["data"]["preview"]["rows"]
    r={**record,"name":"测试证券","measurement_kind":"position","account_label":"甲","observed_at":"2026-11-19","security_id":"EX:AAA"}
    rows=preview("calculation",[{**r,"units":"10","unit_price":"18.000","amount_original":"108.00"}])
    assert rows[0]["action"]=="needs_confirmation" and "市值" in rows[0]["evidence"]["assumptions"]
    rows=preview("signed",[{**r,"amount_original":"-22"}])
    assert rows[0]["action"]=="needs_confirmation" and rows[0]["evidence"]["source_amount"]=="-22"
    sources=[{**r,"amount_original":"60"}, {**r,"account_label":"乙","amount_original":"40"}]
    assert all(v["action"]=="needs_confirmation" for v in preview("individual",sources))
    group,=preview("aggregate",sources,aggregation="security")
    assert group["action"]=="needs_confirmation" and Decimal(group["after"]["amount_original"])==100
    assert len(group["evidence"]["components"])==2


def test_repreview_invalidates_old_agent_approval(local):
    r=seed_asset()
    client=paired(local)[2]
    proposal=invoke(local,client,"create_draft",{"request_id":"test-stale","domain":"assets","records":[r]}).json()["data"]
    previously=proposal["preview"]["rows"][0]
    path="/api/v1/imports/batches/"+proposal["batch_id"]
    holding={**previously["before"],"amount_original":"155"}
    assert local.put("/api/v1/holdings/"+str(holding["id"]),headers=UI,json=holding).is_success
    view=local.post(path+"/preview",headers=UI).json()["data"]
    assert view["revision"] == proposal["revision"]+1
    assert view["preview"]["rows"][0]["coverage_token"] != previously["coverage_token"]
    stale={"revision":proposal["revision"],"indexes":[0],"idempotency_key":"stale-request"}
    assert local.post(path+"/commit",headers=UI,json=stale).status_code==409


def test_cashflow_scheduled_update_preserves_current_estimate(local):
    with SessionLocal() as db:
        member=MemberService.create_member(db,"计划样本")
        category=next(c for c in CashflowService.categories(db) if c.direction=="expense")
        record={"member_id":member.id,"category_id":category.id,"direction":"expense","name":"房租",
                "amount_original":"100","currency":"CNY","frequency_unit":"month"}
        CashflowService.save(db,record); db.commit()
    agent=paired(local)[2]
    future=(date.today()+timedelta(days=90)).isoformat()
    r=invoke(local,agent,"create_draft",{"request_id":"schedule-01","domain":"cashflow","records":[{**record,
             "amount_original":"120","effective_from":future,"evidence_text":"新租约"}]})
    assert r.is_success,r.text
    draft=r.json()["data"]; preview=draft["preview"]["rows"][0]
    assert preview["action"]=="update" and preview["rollover"]["effective_from"]==future
    assert preview["cashflow_impact"]["month"]=={"before":"100.00","after":"120.00"}
    assert local.post("/api/v1/imports/batches/"+draft["batch_id"]+"/commit",headers=UI,
                      json={"revision":1,"indexes":[0],"idempotency_key":"apply-schedule"}).is_success
    def cash(on):
        return invoke(local,agent,"cashflows",{"member_id":record["member_id"],"grain":"month","as_of":on}).json()["data"]
    assert Decimal(cash(date.today().isoformat())["expense"]) == 100
    assert Decimal(cash(future)["expense"]) == 120
    assert len(cash(future)["plans"]) == 2
