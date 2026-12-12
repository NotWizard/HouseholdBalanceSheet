"""Per-client local grants. Only the descriptor contains the bearer secret.

Trusted grant metadata is separate from the file handed to the client. Neither
file belongs to the ledger database, exported migrations, or the Web ticket.
"""
import hashlib
import hmac
import json
import os
import secrets
import subprocess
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


def _discover_skills(skills_root: Path) -> list[dict[str, str]]:
    try:
        folders = sorted(skills_root.iterdir())
    except OSError:
        return []
    skills = []
    for folder in folders:
        manifest = folder / "SKILL.md"
        if folder.is_symlink() or not folder.is_dir() or manifest.is_symlink() or not manifest.is_file():
            continue
        try:
            lines = manifest.read_text(encoding="utf-8-sig").splitlines()
        except (OSError, UnicodeError):
            continue
        fields = {}
        if lines and lines[0] == "---" and "---" in lines[1:]:
            end = lines.index("---", 1)
            for i, line in enumerate(lines[1:end], start=2):
                key, _, value = line.partition(":")
                if key not in ("name", "description"):
                    continue
                value = value.strip()
                if value in (">", ">-", ">+", "|", "|-", "|+"):
                    block = []
                    for part in lines[i:end]:
                        if part and not part[0].isspace():
                            break
                        block.append(part.strip())
                    value = " ".join(filter(None, block))
                if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                    value = value[1:-1]
                fields[key] = value
            lines = lines[end + 1:]
        first_line = next((line.strip().lstrip("#").strip() for line in lines if line.strip()), "")
        skills.append({"name": fields.get("name") or folder.name,
                       "description": fields.get("description") or first_line, "path": str(folder)})
    return skills


def _connection_info(family):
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


def info(family):
    data = _connection_info(family)
    skills_root = Path(data["skill_path"]).parent
    return {**data, "skills_root": str(skills_root), "skills": _discover_skills(skills_root)}


def _public(family, meta):
    return {**_connection_info(family), **{k:meta.get(k) for k in ("id", "name", "scope", "last_used_at")},
            "profile_path": str(_paths(family.ledger_instance_uuid, meta["id"])[1])}


def _grant_metadata(family):
    folder = _paths(family.ledger_instance_uuid, "")[0].parent
    existing = [m for p in sorted(folder.glob("*.json")) if _uuid(p.stem)
                and (m := _read(p)).get("id") == p.stem]
    return sorted(existing, key=lambda meta: meta.get("is_default") is not True)


def list_grants(family):
    with _lock:
        return [_public(family, m) for m in _grant_metadata(family)]


def new_grant(family, name, scope, *, is_default=False):
    gid = str(uuid4())
    token = gid + "." + secrets.token_urlsafe(32)
    lid = family.ledger_instance_uuid
    authority, profile = _paths(lid, gid)
    meta = {"id":gid, "name":name, "scope":scope, "last_used_at":None,
            "digest":hashlib.sha256(token.encode()).hexdigest()}
    if is_default:
        meta["is_default"] = True
    with _lock:
        if len(_grant_metadata(family)) >= 32:
            raise HTTPException(409, "请先撤销不用的连接（每个账本最多 32 个）")
        _write(profile, {"version":1, "origin":f"http://127.0.0.1:{get_settings().app_port}",
                         "ledger_id":lid, "connection_id":gid, "scope":scope, "token":token})
        try:
            _write(authority, meta)
        except OSError:
            profile.unlink(missing_ok=True)
            raise
    return _public(family, meta)


def ensure_default(family, scope="draft"):
    with _lock:
        existing = _grant_metadata(family)
        if existing:
            return _public(family, existing[0])
        try:
            return new_grant(family, "默认本机接入", scope, is_default=True)
        except OSError:
            raise HTTPException(500, "无法创建本机连接，请稍后重试") from None


def _paired_files(ledger_id, gid):
    if not _uuid(gid):
        raise HTTPException(404, "连接不存在")
    authority, path = _paths(ledger_id, gid)
    profile = _read(path) if not path.is_symlink() and path.is_file() else {}
    token = profile.get("token")
    if (profile.get("connection_id") != gid or profile.get("ledger_id") != ledger_id
            or not isinstance(token, str) or token.partition(".")[0] != gid):
        raise HTTPException(404, "本机连接文件不存在或不匹配")
    try:
        meta = authenticate(ledger_id, token)
    except HTTPException:
        raise HTTPException(404, "本机连接文件不存在或不匹配") from None
    return authority, path, meta, profile


def update_scope(family, gid, scope):
    with _lock:
        authority, path, meta, profile = _paired_files(family.ledger_instance_uuid, gid)
        updated = {**meta, "scope": scope}
        try:
            _write(path, {**profile, "scope": scope})
            try:
                _write(authority, updated)
            except OSError:
                # Retain the original descriptor when the authoritative write fails.
                _write(path, profile)
                raise
        except OSError:
            raise HTTPException(500, "无法保存访问范围，请稍后重试") from None
        return _public(family, updated)


def verify_mcp_connection(family, gid):
    ledger_id = family.ledger_instance_uuid
    with _lock:
        _, path, _, _ = _paired_files(ledger_id, gid)
    connector = _connection_info(family)
    invocation = [connector["connector_command"], *connector["connector_args_prefix"], "--profile", str(path), "mcp"]
    frames = (
        {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
            "protocolVersion": "2025-11-25", "capabilities": {},
            "clientInfo": {"name": "homefolio-ui-verify", "version": "1.0.0"},
        }},
        {"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
    )
    detail = None
    read_count = draft_count = 0
    try:
        process = subprocess.run(invocation, input="".join(json.dumps(frame) + "\n" for frame in frames),
                                 encoding="utf-8", capture_output=True, timeout=5, check=True)
        replies = {}
        for line in process.stdout.splitlines():
            if line.strip():
                reply = json.loads(line)
                if (isinstance(reply, dict) and reply.get("jsonrpc") == "2.0"
                        and type(reply.get("id")) is int and "error" not in reply):
                    replies[reply["id"]] = reply.get("result")
        tools = replies[2]["tools"]
        if replies[1]["serverInfo"]["name"] != "homefolio" or not isinstance(tools, list) or not tools:
            raise ValueError
        catalog = {}
        for tool in tools:
            name, read_only = tool["name"], tool["annotations"]["readOnlyHint"]
            if not isinstance(name, str) or not name or name in catalog or type(read_only) is not bool:
                raise ValueError
            catalog[name] = read_only
        read_count = sum(catalog.values())
        draft_count = len(catalog) - read_count
    except subprocess.TimeoutExpired:
        detail = "本机 MCP 检测超时，请稍后重试。"
    except (subprocess.SubprocessError, OSError, ValueError, TypeError, KeyError, RecursionError):
        detail = "无法验证本机 MCP，请检查家底儿是否完整安装。"
    # Read current usage after the subprocess, without ever calling or marking a tool.
    with _lock:
        _, _, meta, _ = _paired_files(ledger_id, gid)
    if detail is None and draft_count != int(meta["scope"] == "draft"):
        detail = "本机 MCP 工具与当前访问范围不一致，请重新检测。"
    if detail:
        read_count = draft_count = 0
    return {"ok": detail is None, "server_name": "homefolio", "tool_count": read_count + draft_count,
            "read_count": read_count, "draft_count": draft_count, "scope": meta["scope"],
            "ledger_name": family.name, "last_used_at": meta.get("last_used_at"), "detail": detail}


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
        with _lock:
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
