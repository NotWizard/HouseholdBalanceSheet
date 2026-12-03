"""Paired, local-only HomeFolio CLI / MCP connector. No DB, model or server runtime."""
import argparse
import hashlib
import hmac
import http.client
import json
import os
import re
import secrets
import stat
import sys
from contextlib import closing
from urllib.parse import urlencode


class ConnectionErrorDetail(Exception):
    def __init__(self, code, message):
        self.code = code
        super().__init__(message)


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")


def decode(data):
    def invalid(_):
        raise ValueError("non-JSON number")
    return json.loads(data.decode("utf-8"), parse_constant=invalid)


def profile_at(path):
    if not path:
        raise ConnectionErrorDetail("not_paired", "请先在家底儿设置中连接 Agent，再用 --profile 指定连接文件。")
    try:
        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
        with os.fdopen(os.open(path, flags), "rb") as file:
            info = os.fstat(file.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_size > 16384:
                raise ValueError
            if os.name == "posix" and (info.st_uid != os.geteuid() or info.st_mode & 0o077):
                raise ConnectionErrorDetail("profile_permissions", "连接文件应仅允许当前用户访问。请在家底儿中重新配对。")
            data = decode(file.read(16385))
        if not isinstance(data, dict) or type(data.get("version")) is not int or data["version"] != 1:
            raise ValueError
        origin = re.fullmatch(r"http://127\.0\.0\.1:([1-9][0-9]{0,4})", data.get("origin", ""))
        if not origin or int(origin[1]) > 65535 or not re.fullmatch(r"[\w.\-]{32,256}", data.get("token", ""), re.ASCII):
            raise ValueError
        if not all(isinstance(data.get(k), str) and 0 < len(data[k]) <= 256 for k in ("connection_id", "ledger_id")):
            raise ValueError
        return data, int(origin[1])
    except FileNotFoundError:
        raise ConnectionErrorDetail("not_paired", "连接文件不存在或已撤销。请打开家底儿，在设置中检查该连接。") from None
    except (OSError, ValueError, TypeError, RecursionError):
        raise ConnectionErrorDetail("invalid_profile", "无法读取有效的本机连接文件，请从家底儿设置重新复制配置。") from None


def response_data(conn, token, *, verified=True):
    response = conn.getresponse()
    raw = response.read(4 * 1024 * 1024 + 1)
    if len(raw) > 4 * 1024 * 1024:
        raise ConnectionErrorDetail("invalid_response", "响应过大，已拒绝输出。")
    if response.status in (401, 403):
        raise ConnectionErrorDetail("denied", "连接已撤销或没有此操作的权限。请在家底儿设置中检查授权。")
    if response.status >= 500 or 300 <= response.status < 400:
        raise ConnectionErrorDetail("unavailable", "账本服务暂不可用，请检查家底儿运行状态。")
    body = decode(raw)
    if token.encode("ascii") in encode(body):
        raise ConnectionErrorDetail("invalid_response", "响应包含凭据，已拒绝输出。")
    if not isinstance(body, dict):
        raise ValueError
    if response.status != 200 or body.get("code") != 0:
        message = body.get("message")
        if not verified:
            raise ConnectionErrorDetail("identity_mismatch", "账本身份检查失败，未发送凭据。请打开正确的应用。")
        raise ConnectionErrorDetail("request_rejected", message[:220] if isinstance(message, str) else "账本拒绝该请求，请核对参数。")
    return body["data"]


def call(path, tool, args):
    if tool not in TOOLS or not isinstance(args, dict):
        raise ConnectionErrorDetail("invalid_input", "未知操作或参数不是 JSON 对象。")
    profile, port = profile_at(path)  # origin can change when the app restarts
    token = profile["token"]
    try:
        # http.client has no proxy, redirect, cookie jar or transparent retry.
        # Never reconnect between the challenge and the authenticated request.
        with closing(http.client.HTTPConnection("127.0.0.1", port, timeout=12)) as conn:
            conn.connect()
            conn.auto_open = False
            challenge = secrets.token_hex(32)
            query = urlencode({"connection_id": profile["connection_id"], "challenge": challenge})
            conn.request("GET", "/agent/v1/identity?" + query)
            identity = response_data(conn, token, verified=False)
            expected = hmac.new(token.encode("ascii"), challenge.encode("ascii"), hashlib.sha256).hexdigest()
            if (not isinstance(identity, dict) or identity.get("ledger_id") != profile["ledger_id"]
                    or not isinstance(identity.get("proof"), str)
                    or not hmac.compare_digest(expected.encode("ascii"), identity["proof"].encode("utf-8"))):
                raise ConnectionErrorDetail("identity_mismatch", "该服务不是已配对的账本。未发送凭据，请重新打开正确的应用。")
            if conn.sock is None:
                raise ConnectionErrorDetail("unavailable", "账本连接中断，未发送凭据，请稍后重试。")
            packet = encode(args)
            if len(packet) > MAX_FRAME:
                raise ConnectionErrorDetail("input_too_large", "请求过大，请拆分草稿。")
            conn.request("POST", "/agent/v1/" + tool, packet,
                         {"Content-Type": "application/json", "Authorization": "Bearer " + token})
            return response_data(conn, token)
    except (OSError, http.client.HTTPException):
        raise ConnectionErrorDetail("unavailable", "无法连接配对的账本，请打开家底儿；重试草稿应复用原 request_id。") from None
    except (ValueError, TypeError, KeyError, RecursionError):
        raise ConnectionErrorDetail("invalid_response", "账本返回无效数据，请检查客户端与连接器版本。") from None


def obj(properties=None, required=()):
    return {"type":"object", "properties":properties or {}, "additionalProperties":False, "required":list(required)}


def choice(*items):
    return {"type":"string", "enum":list(items)}


STRING = {"type":"string"}
ID = {"type":"integer", "minimum":1}
MEMBER = {"member_id":ID}
COMMON = {**MEMBER, "name":STRING, "currency":STRING, "amount_original":{"type":"string","description":"Signed original-currency decimal, not a converted amount."},
          "evidence_text":{"type":"string","description":"Short source evidence; do not include API keys, full account IDs or raw images."},
          "account_label":STRING,"observed_at":STRING,"assumptions":STRING,"existing_id":ID}
REQUIRED = ["member_id","name","currency","amount_original","evidence_text"]
ASSET = obj({**COMMON,"type":choice("asset","liability"),"category_l3_id":ID,"measurement_kind":choice("position","cash","account_total","estimate","unknown"),
             "security_id":STRING,"units":STRING,"unit_price":STRING},[*REQUIRED,"type","category_l3_id"])
CASHFLOW = obj({**COMMON,"direction":choice("income","expense"),"category_id":ID,"frequency_unit":choice("day","week","month","year","once"),
                "interval":ID,"effective_from":STRING,"effective_to":STRING,"one_off_date":STRING,"status":choice("active","paused"),"note":STRING},
               [*REQUIRED,"direction","category_id","frequency_unit"])
TOOLS = {
    "status": ("Identify the paired ledger and read its currency, version and granted scope.",obj()),
    "catalog": ("Read the ledger's member IDs and asset/liability and cash-flow categories. Use actual IDs for proposals.",obj()),
    "summary": ("Read the application-calculated asset/liability summary. Preserve original currencies and estimation qualifiers.",obj(MEMBER)),
    "holdings": ("Read matching current holdings, with offset/limit. Use summary instead for totals.",obj({**MEMBER,"type":choice("asset","liability"),"keyword":STRING,"offset":{"type":"integer","minimum":0},"limit":{"type":"integer","minimum":1,"maximum":500}})),
    "cashflows": ("Read major planned income and expenses; monthly/weekly estimates are not actual transactions.",obj({**MEMBER,"grain":choice("month","week"),"as_of":{"type":"string","format":"date"}})),
    "create_draft": ("Propose records for trusted human review in HomeFolio. This does NOT update balances. Reuse request_id on retry. Use catalog IDs; never send approval flags or images.",
                     obj({"domain":choice("assets","cashflow"),"records":{"type":"array","minItems":1,"items":{"anyOf":[ASSET,CASHFLOW]}},
                          "request_id":{"type":"string","minLength":8,"maxLength":100},"aggregation":choice("individual","security","category")},["domain","records","request_id"])),
    "draft_status": ("Read the existing preflight, approval state or commit receipt of this connection's draft.",obj({"batch_id":STRING},["batch_id"])),
}
MAX_FRAME = 1024 * 1024
MODERN = "2026-07-28"
LEGACY = ("2025-11-25","2025-06-18","2025-03-26","2024-11-05")
PREFIX = "io.modelcontextprotocol/"
INFO = {"name":"homefolio","version":"1.0.0"}  # connector protocol implementation, independent of ledger version
INSTRUCTIONS = "Use status to verify the local ledger. Read only what is needed. Drafts are proposals; only a person in the HomeFolio app can confirm them."


def tools_list(path):
    profile, _port = profile_at(path)
    return [{"name":name,"description":desc,"inputSchema":schema,
             "annotations":{"readOnlyHint":name != "create_draft","destructiveHint":False,"openWorldHint":False,"idempotentHint":True}}
            for name,(desc,schema) in TOOLS.items() if name != "create_draft" or profile.get("scope") != "read"]


def rpc_error(req_id, code, message, data=None):
    error = {"code":code,"message":message}
    if data is not None:
        error["data"] = data
    return {"jsonrpc":"2.0","id":req_id,"error":error}


def rpc(request, path, session):
    if not isinstance(request, dict) or request.get("jsonrpc") != "2.0" or not isinstance(request.get("method"), str):
        return rpc_error(None,-32600,"Invalid request")
    if "id" not in request:  # initialized / cancelled notifications must never receive a reply
        return None
    req_id, method, params = request["id"], request["method"], request.get("params", {})
    if type(req_id) not in (str,int):
        return rpc_error(None,-32600,"Invalid request ID")
    if not isinstance(params, dict) or not isinstance(params.get("_meta",{}),dict):
        return rpc_error(req_id,-32602,"Invalid params")
    meta = params.get("_meta", {})
    version = meta.get(PREFIX+"protocolVersion")
    modern = version is not None
    if modern and version != MODERN:
        return rpc_error(req_id,-32022,"Unsupported protocol version",{"supported":[MODERN],"requested":version})
    if modern and not isinstance(meta.get(PREFIX+"clientCapabilities"),dict):
        return rpc_error(req_id,-32602,"Missing client capabilities")
    if method == "initialize" and not modern:
        if not isinstance(params.get("protocolVersion"),str):
            return rpc_error(req_id,-32602,"Missing protocolVersion")
        session["initialized"] = True
        selected = params["protocolVersion"] if params["protocolVersion"] in LEGACY else LEGACY[0]
        result = {"protocolVersion":selected,"serverInfo":INFO,"capabilities":{"tools":{}},"instructions":INSTRUCTIONS}
    elif method == "server/discover" and modern:
        result = {"supportedVersions":[MODERN,*LEGACY],"capabilities":{"tools":{}},"instructions":INSTRUCTIONS}
    elif method == "ping":
        result = {}
    elif not modern and not session.get("initialized"):
        return rpc_error(req_id,-32602,"Initialize or supply MCP request metadata first")
    elif method == "tools/list":
        if params.get("cursor") is not None:
            return rpc_error(req_id,-32602,"Invalid cursor")
        try:
            result = {"tools":tools_list(path)}
        except ConnectionErrorDetail as exc:
            return rpc_error(req_id,-32603,str(exc))
    elif method == "tools/call":
        name, args = params.get("name"), params.get("arguments",{})
        if not isinstance(name,str) or name not in TOOLS or not isinstance(args,dict):
            return rpc_error(req_id,-32602,"Unknown tool or invalid arguments")
        try:
            data = call(path, name, args)
            result = {"content":[{"type":"text","text":encode(data).decode()}]}
        except ConnectionErrorDetail as exc:
            result = {"isError":True,"content":[{"type":"text","text":encode({"error":exc.code,"message":str(exc)}).decode()}]}
    else:
        return rpc_error(req_id,-32601,"Method not found")
    if modern:
        result.update(resultType="complete", _meta={PREFIX+"serverInfo":INFO})
    return {"jsonrpc":"2.0","id":req_id,"result":result}


def serve(path, reader, writer):
    session = {}
    while line := reader.readline(MAX_FRAME + 1):
        if len(line) > MAX_FRAME:
            while line and not line.endswith(b"\n"):
                line = reader.readline(MAX_FRAME + 1)
            reply = rpc_error(None,-32600,"Request too large")
        else:
            try:
                reply = rpc(decode(line), path, session)
            except (ValueError, RecursionError):
                reply = rpc_error(None,-32700,"Invalid JSON")
        if reply is not None:
            writer.write(encode(reply) + b"\n")
            writer.flush()


def main(argv=None):
    parser = argparse.ArgumentParser(prog="homefolio", description="家底儿本地 Agent 连接器；仅应用界面可确认写入。")
    parser.add_argument("--profile", default=os.getenv("HOMEFOLIO_PROFILE"), help="设置 → 连接 Agent 生成的连接文件路径")
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ["doctor", *TOOLS, "mcp"]:
        sub = commands.add_parser(name.replace("_","-"), help=(TOOLS[name][0] if name in TOOLS else
                                    "Check the paired connection" if name == "doctor" else "Start MCP on stdio"))
        if name in ("holdings","summary","cashflows"):
            sub.add_argument("--member-id",type=int)
        if name == "holdings":
            sub.add_argument("--type",choices=["asset","liability"])
            sub.add_argument("--keyword")
            sub.add_argument("--offset",type=int)
            sub.add_argument("--limit",type=int)
        elif name == "cashflows":
            sub.add_argument("--grain",choices=["month","week"])
            sub.add_argument("--as-of")
        elif name == "create_draft":
            sub.add_argument("--stdin",action="store_true",required=True,help="Read the full draft request as UTF-8 JSON from stdin")
        elif name == "draft_status":
            sub.add_argument("batch_id")
    values = vars(parser.parse_args(argv))
    path, command = values.pop("profile"), values.pop("command").replace("-","_")
    if command == "mcp":
        serve(path,sys.stdin.buffer,sys.stdout.buffer)
        return 0
    try:
        if command == "create_draft":
            line = sys.stdin.buffer.read(MAX_FRAME+1)
            if len(line) > MAX_FRAME:
                raise ConnectionErrorDetail("input_too_large","请求过大，请拆分草稿。")
            try:
                args = decode(line)
            except (ValueError, RecursionError):
                raise ConnectionErrorDetail("invalid_input","stdin 不是有效的 UTF-8 JSON。") from None
        else:
            args = {k:v for k,v in values.items() if v is not None}
        payload = call(path, "status" if command == "doctor" else command, args)
        sys.stdout.buffer.write(encode(payload)+b"\n")
        return 0
    except ConnectionErrorDetail as exc:
        sys.stderr.buffer.write(encode({"error":exc.code,"message":str(exc)})+b"\n")
        return 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except BrokenPipeError:
        sys.exit(1)
