"""本机 API 鉴权依赖项。

当 `Settings.require_auth=True` 时，所有挂在受保护 router 下的端点都必须携带
`X-HBS-Token` 请求头，且其值与 `Settings.api_token` 完全一致。
本地 Web 启动器还支持 HttpOnly 会话 Cookie；写操作必须来自同源页面。

`/health` 与前端静态文件路由不受影响 —— 它们不应用此依赖。
"""

from __future__ import annotations

import hmac

from fastapi import APIRouter, Header, HTTPException, Request, status
from fastapi.responses import RedirectResponse


def verify_api_token(request: Request, x_hbs_token: str | None = Header(default=None)) -> None:
    # 在函数内部 import，使得测试中 reload(config_module) 能反映最新设置；
    # 顶层 import 会绑定到首次加载时的 get_settings 函数对象，导致后续 reload 失效。
    from app.core.config import get_settings

    settings = get_settings()
    if not settings.require_auth:
        return

    expected = settings.api_token or ""
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="API token is not configured",
        )

    if x_hbs_token is not None and hmac.compare_digest(x_hbs_token.encode(), expected.encode()):
        return

    if x_hbs_token is None and settings.app_env == "local-web":
        cookie = request.cookies.get(f"hbs_web_{settings.app_port}", "")
        if hmac.compare_digest(cookie.encode(), expected.encode()):
            origin = f"http://127.0.0.1:{settings.app_port}"
            if request.method not in {"GET", "HEAD", "OPTIONS"} and request.headers.get("origin") != origin:
                raise HTTPException(status_code=403, detail="Same-origin request required")
            return

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid API token",
        headers={"WWW-Authenticate": "Token"},
    )


local_web_router = APIRouter()


@local_web_router.get("/_local/open", include_in_schema=False)
def open_local_web(request: Request, ticket: str = "") -> RedirectResponse:
    from app.core.config import get_settings

    settings = get_settings()
    expected = getattr(request.app.state, "local_web_ticket", "")
    if not expected or not hmac.compare_digest(ticket.encode(), expected.encode()):
        raise HTTPException(
            status_code=401, detail="请重新运行本地 Web 启动器打开已授权页面"
        )
    response = RedirectResponse("/", status_code=303, headers={
        "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
    })
    response.set_cookie(
        f"hbs_web_{settings.app_port}", settings.api_token or "",
        httponly=True, samesite="strict", path="/api",
    )
    return response
