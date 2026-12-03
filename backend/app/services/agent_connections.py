"""Per-client local grants. Only the descriptor contains the bearer secret.

Trusted grant metadata is separate from the file handed to the client. Neither
file belongs to the ledger database, exported migrations, or the Web ticket.
"""
import hashlib
import hmac
import json
import os
import secrets
import sys
from datetime import UTC, datetime
from pathlib import Path
from tempfile import mkstemp
from threading import RLock
from uuid import UUID, uuid4

from fastapi import HTTPException, Request

from app.core.config import get_settings

_lock = RLock()


def enabled():
    s = get_settings()
    return bool(s.require_auth and s.api_token and s.app_host == "127.0.0.1")


def require_local(request: Request, *, connector=False):
    s = get_settings()
    origin = f"http://127.0.0.1:{s.app_port}"
    if (not enabled() or not request.client or request.client.host != "127.0.0.1"
            or request.headers.get("host") != origin.removeprefix("http://")
            or (request.headers.get("origin") not in ((None,) if connector else (None, origin)))):
        raise HTTPException(403, "仅限已鉴权的本机应用连接")


def _root():
    # Use the normal OS user profile even for a ledger on a shared/removable disk.
    override = get_settings().agent_profile_dir
    if override:
        return Path(override).resolve()
    if sys.platform == "darwin":
        return Path.home() / "Library/Application Support/HomeFolio/Agent"
    if os.name == "nt":
        return Path(os.environ["LOCALAPPDATA"]) / "HomeFolio/Agent"
    return Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "homefolio/agent"


def _paths(ledger_id, grant_id):
    s = get_settings()
    # Identical copies of a database at different paths are separate installations.
    namespace = hashlib.sha256(json.dumps([ledger_id, str(Path(s.storage_dir).resolve()), s.database_url]).encode()).hexdigest()
    root = _root()
    return root / "grants" / namespace / f"{grant_id}.json", root / "profiles" / f"{grant_id}.json"


def _write(path, data):
    for folder in (_root(), path.parent.parent, path.parent):
        folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    fd, tmp = mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)


def _read(path):
    try:
        obj = json.loads(path.read_text("utf-8"))
        return obj if isinstance(obj, dict) else {}
    except (ValueError, OSError):
        return {}


def _uuid(value):
    try:
        return str(UUID(value)) == value
    except (ValueError, TypeError, AttributeError):
        return False


def info(family):
    executable = Path(sys.executable)
    frozen = getattr(sys, "frozen", False)
    command = executable.with_name("homefolio.exe" if os.name == "nt" else "homefolio") if frozen else executable
    backend = Path(__file__).resolve().parents[2]
    asset_root = command.parent if frozen else backend.parent
    return {"ledger_id": family.ledger_instance_uuid, "ledger_name": family.name, "available": enabled(),
            "reason": None if enabled() else "请打开 Mac 客户端或本地 Web 启动器；未鉴权的开发服务不能配对",
            "connector_command": str(command), "connector_args_prefix": [] if frozen else [str(backend / "homefolio.py")],
            "skill_path":str(asset_root / "skills" / "homefolio"),
            "guide_path":str(asset_root / ("Agent-Quickstart.md" if frozen else "docs/agent-quickstart.md")),
            "host_kind": get_settings().app_env}


def _public(family, meta):
    return {**info(family), **{k:meta.get(k) for k in ("id", "name", "scope", "last_used_at")},
            "profile_path": str(_paths(family.ledger_instance_uuid, meta["id"])[1])}


def list_grants(family):
    folder = _paths(family.ledger_instance_uuid, "")[0].parent
    with _lock:
        return [_public(family, m) for p in sorted(folder.glob("*.json")) if _uuid(p.stem)
                and (m := _read(p)).get("id") == p.stem]


def new_grant(family, name, scope):
    gid = str(uuid4())
    token = gid + "." + secrets.token_urlsafe(32)
    lid = family.ledger_instance_uuid
    authority, profile = _paths(lid, gid)
    meta = {"id":gid, "name":name, "scope":scope, "last_used_at":None,
            "digest":hashlib.sha256(token.encode()).hexdigest()}
    with _lock:
        if len(list_grants(family)) >= 32:
            raise HTTPException(409, "请先撤销不用的连接（每个账本最多 32 个）")
        _write(profile, {"version":1, "origin":f"http://127.0.0.1:{get_settings().app_port}",
                         "ledger_id":lid, "connection_id":gid, "scope":scope, "token":token})
        try:
            _write(authority, meta)
        except OSError:
            profile.unlink(missing_ok=True)
            raise
    return _public(family, meta)


def revoke(family, gid):
    if not _uuid(gid):
        raise HTTPException(404, "连接不存在")
    authority, profile = _paths(family.ledger_instance_uuid, gid)
    with _lock:
        if not authority.exists():
            raise HTTPException(404, "连接不存在")
        authority.unlink()  # invalidate even cached copies before deleting the descriptor
        profile.unlink(missing_ok=True)


def authenticate(ledger_id, token):
    if not isinstance(token,str):
        raise HTTPException(401, "连接凭据无效")
    gid = token.partition(".")[0]
    if _uuid(gid) and len(token) <= 256 and token.isascii():
        meta = _read(_paths(ledger_id, gid)[0])
        if (meta.get("id") == gid and meta.get("scope") in ("draft","read")
                and isinstance(meta.get("digest"),str) and hmac.compare_digest(meta["digest"], hashlib.sha256(token.encode()).hexdigest())):
            return meta
    raise HTTPException(401, "连接凭据无效、已撤销或账本已切换")


def challenge_proof(ledger_id, gid, challenge):
    if not _uuid(gid):
        raise HTTPException(401, "连接无效")
    token = _read(_paths(ledger_id, gid)[1]).get("token", "")
    authenticate(ledger_id, token)
    if token.partition(".")[0] != gid:
        raise HTTPException(401, "连接无效")
    return {"ledger_id":ledger_id, "proof":hmac.new(token.encode(),challenge.encode(),hashlib.sha256).hexdigest()}


def mark_used(ledger_id, gid):
    with _lock:
        path = _paths(ledger_id, gid)[0]
        meta = _read(path)
        if meta:  # do not recreate a grant revoked during an in-flight request
            _write(path, {**meta, "last_used_at":datetime.now(UTC).isoformat()})


def refresh_origins():
    if not enabled() or not (_root() / "grants").is_dir():
        return
    from app.core.database import SessionLocal
    from app.services.common import get_default_family
    with SessionLocal() as db, _lock:
        family = get_default_family(db)
        for meta in list_grants(family):
            path = Path(meta["profile_path"])
            data = _read(path)
            try:
                authenticate(family.ledger_instance_uuid, data.get("token", ""))
            except HTTPException:
                continue
            if data.get("connection_id") == meta["id"] and data.get("ledger_id") == family.ledger_instance_uuid:
                try:
                    _write(path, {**data, "origin":f"http://127.0.0.1:{get_settings().app_port}", "scope":meta["scope"]})
                except OSError:
                    # An inaccessible client descriptor must not prevent opening the ledger.
                    continue
