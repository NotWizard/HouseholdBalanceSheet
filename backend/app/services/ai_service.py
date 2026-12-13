"""Bounded multimodal HTTP adapters; models can return data, never execute tools."""
import base64
import hashlib
import ipaddress
import json
import socket
import time
from io import BytesIO
from urllib.parse import urlsplit, quote

from app.core.exceptions import AppError
from app.core.config import get_settings
from app.models.ai_import import AIProvider


def __getattr__(name: str):
    if name == "httpx":
        import httpx as _httpx

        globals()["httpx"] = _httpx
        return _httpx
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")

_session_keys: dict[str, tuple[str, float, str]] = {}
_PROXY_DNS_RANGE = ipaddress.ip_network("198.18.0.0/15")


def provider_scope(provider: AIProvider) -> str:
    return hashlib.sha256(json.dumps([provider.provider, provider.protocol, provider.base_url.rstrip("/")]).encode()).hexdigest()


def put_session_key(provider_id: str, key: str, scope: str) -> None:
    if not key.strip() or "\r" in key or "\n" in key:
        raise AppError(4001, "API Key不可为空或包含换行")
    _session_keys[provider_id] = (key.strip(), time.monotonic() + 1800, scope)


def clear_session_key(provider_id: str) -> None:
    _session_keys.pop(provider_id, None)


def take_key(provider: AIProvider) -> str:
    # Desktop supplies a key for each operation. Web sessions re-authorize through the settings form.
    value = _session_keys.pop(provider.id, None)
    if value and value[2] != provider_scope(provider):
        raise AppError(4001, "服务地址/协议已变化，请重新授权密钥")
    settings = get_settings()
    canonical = {"openai": "https://api.openai.com/v1", "deepseek": "https://api.deepseek.com", "gemini": "https://generativelanguage.googleapis.com/v1beta", "anthropic": "https://api.anthropic.com", "custom": settings.ai_custom_base_url}
    secret = getattr(settings, f"ai_{provider.provider}_key", None)
    env_key = secret.get_secret_value() if secret and provider.base_url.rstrip("/") == canonical.get(provider.provider) else ""
    key = value[0] if value and value[1] > time.monotonic() else env_key
    if not key:
        raise AppError(4001, "未配置可用密钥，请在AI设置中授权本次操作")
    return key


def validate_url(url: str, allow_local_http: bool, *, resolve_dns: bool = False, provider: str = "") -> str:
    try:
        parts = urlsplit(url)
        parts.port
    except ValueError as error:
        raise AppError(4001, "服务地址格式或端口不正确") from error
    if not parts.hostname or parts.username or parts.password or parts.query or parts.fragment:
        raise AppError(4001, "Base URL不得包含凭据、查询参数或片段")
    host = parts.hostname.lower()
    if host in ("metadata.google.internal", "metadata", "169.254.169.254"):
        raise AppError(4001, "不允许访问元数据服务")
    addresses = []
    literal = False
    try:
        addresses = [ipaddress.ip_address(host)]
        literal = True
    except ValueError:
        if host == "localhost":
            addresses = [ipaddress.ip_address("127.0.0.1")]
        elif resolve_dns:
            try:
                addresses = [ipaddress.ip_address(entry[4][0]) for entry in socket.getaddrinfo(host, parts.port or 443, type=socket.SOCK_STREAM)]
            except OSError as error:
                raise AppError(4001, "服务地址DNS解析失败，请检查地址或网络") from error
    local = (literal or host == "localhost") and bool(addresses) and all(address.is_loopback for address in addresses)
    if parts.scheme != "https" and not (parts.scheme == "http" and local and allow_local_http):
        raise AppError(4001, "远程服务必须使用HTTPS；本机HTTP需要明确开启")
    # A proxy's synthetic DNS answer is not the TLS identity. Only the fixed
    # first-party HTTPS origin is eligible; both callers forbid redirects.
    official = provider == "deepseek" and url.rstrip("/") in ("https://api.deepseek.com", "https://api.deepseek.com/v1")
    if any(not address.is_global and not (official and address in _PROXY_DNS_RANGE)
           for address in addresses) and not (local and allow_local_http):
        raise AppError(4001, "服务地址解析到私有或保留网络，请检查 Base URL 和 DNS/代理；本机选项仅用于回环服务")
    return url.rstrip("/")


def validate_image(content: bytes) -> tuple[str, bytes]:
    if len(content) > 10 * 1024 * 1024:
        raise AppError(4001, "单图最多10MB")
    from PIL import Image

    try:
        with Image.open(BytesIO(content)) as image:
            if image.format not in ("PNG", "JPEG", "WEBP") or image.width * image.height > 20_000_000:
                raise AppError(4001, "只支持PNG/JPEG/WebP，解码尺寸最多2000万像素")
            mime = {"PNG": "image/png", "JPEG": "image/jpeg", "WEBP": "image/webp"}[image.format]
            image.verify()
        return mime, content
    except AppError:
        raise
    except Exception as error:
        raise AppError(4001, "图片无法解码，请重新导出或裁剪") from error


def sniff_image_mime(header: bytes) -> str | None:
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if header.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return "image/webp"
    return None


def test_image() -> bytes:
    from PIL import Image, ImageDraw

    image = Image.new("RGB", (360, 100), "white")
    ImageDraw.Draw(image).text((20, 25), "VALUE = 314", fill="black", font_size=34)
    stream = BytesIO()
    image.save(stream, format="PNG")
    return stream.getvalue()


def upstream_error(status: int, operation: str) -> AppError:
    hint = {401: "密钥未通过服务商验证，请核对该服务的 API Key",
            403: "服务商拒绝访问，请检查账号权限或访问地区",
            402: "请检查服务商账户余额", 429: "请求受限，请稍后重试"}.get(status)
    if not hint:
        hint = "请检查服务地址；也可手动填写模型 ID" if operation == "模型列表" else "请检查模型 ID、协议和输入能力"
    return AppError(4001, f"{operation}：服务商返回 HTTP {status}，{hint}")


def call_model(provider: AIProvider, key: str, prompt: str, images: list[tuple[str, bytes]], schema: dict, timeout_seconds: int = 120) -> tuple[dict, dict]:
    if provider.model == "__select_model__":
        raise AppError(4001, "请先选择模型并保存配置")
    base = validate_url(provider.base_url, provider.allow_local_http, resolve_dns=True, provider=provider.provider)
    headers = {"Authorization": f"Bearer {key}"}
    b64images = [(mime, base64.b64encode(content).decode("ascii")) for mime, content in images]
    if provider.protocol == "responses":
        url = base + "/responses"
        content = [{"type": "input_text", "text": prompt}] + [{"type": "input_image", "image_url": f"data:{mime};base64,{data}"} for mime, data in b64images]
        payload = {"model": provider.model, "input": [{"role": "user", "content": content}], "max_output_tokens": 16000,
                   "text": {"format": {"type": "json_schema", "name": "homefolio_records", "strict": True, "schema": schema}}}
        if provider.provider == "deepseek" and base in ("https://api.deepseek.com", "https://api.deepseek.com/v1"):
            payload["reasoning"] = {"effort": "none"}
            for part in content[1:]:
                part["detail"] = "high"
    elif provider.protocol == "chat":
        url = base + "/chat/completions"
        content = [{"type": "text", "text": prompt}] + [{"type": "image_url", "image_url": {"url": f"data:{mime};base64,{data}"}} for mime, data in b64images]
        payload = {"model": provider.model, "messages": [{"role": "user", "content": content}], "max_tokens": 16000,
                   "response_format": {"type": "json_schema", "json_schema": {"name": "homefolio_records", "strict": True, "schema": schema}}}
    elif provider.protocol == "gemini":
        url = base + f"/models/{quote(provider.model, safe='')}:generateContent"
        headers = {"x-goog-api-key": key}
        content = [{"text": prompt}] + [{"inlineData": {"mimeType": mime, "data": data}} for mime, data in b64images]
        payload = {"contents": [{"role": "user", "parts": content}], "generationConfig": {"responseMimeType": "application/json", "responseJsonSchema": schema, "maxOutputTokens": 16000}}
    else:
        url = base + "/v1/messages" if not base.endswith("/v1") else base + "/messages"
        headers = {"x-api-key": key, "anthropic-version": "2023-06-01"}
        content = [{"type": "text", "text": prompt}] + [{"type": "image", "source": {"type": "base64", "media_type": mime, "data": data}} for mime, data in b64images]
        payload = {"model": provider.model, "max_tokens": 16000, "messages": [{"role": "user", "content": content}],
                   "output_config": {"format": {"type": "json_schema", "schema": schema}}}
    _httpx = globals().get("httpx")
    if _httpx is None:
        import httpx as _httpx

        globals()["httpx"] = _httpx
    deadline = time.monotonic() + timeout_seconds
    for attempt in range(2):
        try:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise AppError(4001, "AI请求超过时限，账本未修改")
            with _httpx.Client(timeout=_httpx.Timeout(remaining, connect=min(15, remaining)), follow_redirects=False) as client:
                with client.stream("POST", url, headers=headers, json=payload) as response:
                    if response.status_code in (429, 502, 503, 504) and attempt == 0:
                        time.sleep(1)
                        continue
                    if not response.is_success:
                        raise upstream_error(response.status_code, "模型请求")
                    chunks, size = [], 0
                    for chunk in response.iter_bytes():
                        if time.monotonic() > deadline:
                            raise AppError(4001, "AI请求超过时限，账本未修改")
                        size += len(chunk)
                        if size > 4 * 1024 * 1024:
                            raise AppError(4001, "AI响应超过4MB限制")
                        chunks.append(chunk)
                    body = json.loads(b"".join(chunks))
            if provider.protocol == "responses":
                if body.get("status") in ("incomplete", "failed"):
                    reason = (body.get("incomplete_details") or {}).get("reason")
                    hint = "输出长度不足，请将资料按账户分批" if reason == "max_output_tokens" else "服务商未完成输出，请检查资料或分批重试"
                    raise AppError(4001, f"{hint}；不接受部分记录，账本未修改")
                text = "".join(part.get("text", "") for item in body.get("output", []) for part in item.get("content", []) if part.get("type") == "output_text")
            elif provider.protocol == "chat":
                text = body["choices"][0]["message"]["content"]
            elif provider.protocol == "gemini":
                text = "".join(part.get("text", "") for part in body["candidates"][0]["content"]["parts"] if not part.get("thought"))
            else:
                text = "".join(part.get("text", "") for part in body.get("content", []) if part.get("type") == "text")
            if len(key) >= 8 and key in text:
                raise AppError(4001, "服务响应包含敏感凭据，已拒绝保存")
            if not text.strip():
                raise AppError(4001, "模型未提供可读的 JSON 正文，请按账户分批重试；账本未修改")
            result = json.loads(text)
            if not isinstance(result, dict):
                raise ValueError("expected object")
            usage = body.get("usage") or body.get("usageMetadata") or {}
            if not isinstance(usage, dict):
                usage = {}
            token_fields = ("input_tokens", "output_tokens", "total_tokens", "prompt_tokens", "completion_tokens", "promptTokenCount", "candidatesTokenCount", "totalTokenCount")
            return result, {field: value for field, value in usage.items() if field in token_fields and type(value) is int and value >= 0}
        except AppError:
            raise
        except _httpx.RequestError as error:
            if attempt == 0:
                continue
            raise AppError(4001, "AI服务连接超时或网络不可用；账本未修改") from error
        except (KeyError, IndexError, TypeError, ValueError, AttributeError) as error:
            raise AppError(4001, "模型未返回合法的结构化JSON，请更换支持结构化输出的模型") from error
    raise AppError(4001, "AI请求失败")


def recognition_schema(domain: str) -> dict:
    fields = {
        "name": "string", "currency": "string", "amount_original": "string", "member_id": "integer",
        "existing_id": "integer", "note": "string",
        "source_file_id": "string", "evidence_text": "string", "account_label": "string", "assumptions": "string",
        "observed_at": "string", "measurement_kind": "string"}
    if domain == "assets":
        fields.update(type="string", category_l3_id="integer", security_id="string", units="string", unit_price="string")
    else:
        fields.update(direction="string", frequency_unit="string", interval="integer", category_id="integer", one_off_date="string")
    properties = {key: {"type": [kind, "null"]} for key, kind in fields.items()}
    return {"type": "object", "additionalProperties": False, "properties": {"records": {"type": "array", "items": {
        "type": "object", "additionalProperties": False, "properties": properties, "required": list(properties)}}}, "required": ["records"]}
