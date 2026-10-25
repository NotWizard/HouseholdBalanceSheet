from pathlib import Path
from types import SimpleNamespace

from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.security import local_web_router, verify_api_token
import app.core.config as config_module
from build_local_web import build_args
import local_web


def test_browser_session_and_same_origin_writes(monkeypatch):
    settings = SimpleNamespace(require_auth=True, api_token="session-secret", app_env="local-web", app_port=12345)
    monkeypatch.setattr(config_module, "get_settings", lambda: settings)
    app = FastAPI()
    app.state.local_web_ticket = "entry-secret"
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])
    app.include_router(local_web_router)

    @app.api_route("/api/v1/check", methods=["GET", "POST"], dependencies=[Depends(verify_api_token)])
    def check():
        return {"ok": True}

    @app.get("/")
    def root():
        return {}

    origin = "http://127.0.0.1:12345"
    with TestClient(app, base_url=origin) as client:
        assert client.get("/api/v1/check").status_code == 401
        assert client.get("/_local/open?ticket=invalid").status_code == 401
        assert client.get("/_local/open?ticket=非ASCII").status_code == 401
        entry = client.get("/_local/open?ticket=entry-secret", follow_redirects=False)
        assert entry.status_code == 303 and entry.headers["location"] == "/"
        cookie = entry.headers["set-cookie"]
        assert "HttpOnly" in cookie and "SameSite=strict" in cookie and "Path=/api" in cookie
        assert entry.headers["cache-control"] == "no-store"
        assert client.get("/api/v1/check").status_code == 200
        assert client.get("/api/v1/check", headers={"Host": "attacker.test"}).status_code == 400
        for headers in ({}, {"Origin": "https://attacker.test"}, {"Origin": "http://127.0.0.1:12346"}):
            assert client.post("/api/v1/check", headers=headers).status_code == 403
        assert client.post("/api/v1/check", headers={"Origin": origin}).status_code == 200
        assert client.post("/api/v1/check", headers={"X-HBS-Token": "wrong"}).status_code == 401
        settings.app_env = "desktop"
        assert client.get("/api/v1/check").status_code == 401
        assert client.post("/api/v1/check", headers={"X-HBS-Token": "session-secret"}).status_code == 200


def test_data_locations_lock_and_build_resources(monkeypatch, tmp_path):
    with (tmp_path / "lock").open("w+b") as first, (tmp_path / "lock").open("r+b") as second:
        assert local_web.acquire_instance_lock(first)
        assert not local_web.acquire_instance_lock(second)
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    monkeypatch.setattr(local_web.sys, "platform", "win32")
    assert local_web.default_data_dir() == tmp_path / "HomeFolio" / "Web" / "data"
    monkeypatch.setattr(local_web.sys, "platform", "darwin")
    assert local_web.default_data_dir() == Path.home() / "Library" / "Application Support" / "HomeFolio Web" / "data"
    monkeypatch.undo()
    root = tmp_path / "project"
    args, bundle = build_args(root)
    assert bundle.name == "HomeFolio-Web"
    assert "dist-local-web" in bundle.parts
    assert args[args.index("--name") + 1] == "HomeFolio-Web"
    assert str(root / "backend" / "local_web.py") == args[-1]
    assert f"{root / 'frontend' / 'dist'}:frontend-dist" in args
    assert f"{root / 'backend' / 'db_migrations'}:db_migrations" in args
    assert args[args.index("--collect-data") + 1] == "tzdata"
