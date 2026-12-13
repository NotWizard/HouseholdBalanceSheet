from contextlib import asynccontextmanager
from decimal import Decimal
from pathlib import Path
from typing import Any

import orjson
from fastapi import FastAPI
from fastapi import HTTPException
from fastapi.exception_handlers import http_exception_handler
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.responses import Response
from fastapi.exceptions import RequestValidationError


def _orjson_default(obj: Any) -> Any:
    if isinstance(obj, Decimal):
        return float(obj)
    raise TypeError(f"Type is not JSON serializable: {type(obj).__name__}")


class FastJSONResponse(Response):
    media_type = "application/json"

    def render(self, content: Any) -> bytes:
        return orjson.dumps(content, default=_orjson_default, option=orjson.OPT_NON_STR_KEYS)

from app.api.v1 import router as api_router
from app.api.v1.agent import tools as agent_router
from app.services.agent_connections import refresh_origins
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.response import err
from app.services.bootstrap_runtime import run_application_shutdown
from app.services.bootstrap_runtime import run_application_startup

settings = get_settings()
frontend_dist_dir = Path(settings.frontend_dist_dir).resolve() if settings.frontend_dist_dir else None
frontend_index_file = frontend_dist_dir / "index.html" if frontend_dist_dir else None


def _status_code_for_app_error(code: int) -> int:
    if 4040 <= code < 4050:
        return 404
    if code == 4090:
        return 409
    if code == 5000:
        return 500
    return 400


@asynccontextmanager
async def lifespan(app: FastAPI):  # type: ignore[no-untyped-def]
    run_application_startup()
    refresh_origins()
    try:
        yield
    finally:
        run_application_shutdown()


app = FastAPI(title="家底儿 · HomeFolio", lifespan=lifespan, default_response_class=FastJSONResponse)


@app.exception_handler(HTTPException)
async def http_error(request, exc: HTTPException):
    if request.url.path.startswith(("/agent/v1/", "/api/v1/agent/")):
        return FastJSONResponse(status_code=exc.status_code, content=err(exc.status_code, str(exc.detail)),
                                headers=exc.headers)
    return await http_exception_handler(request, exc)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request, exc: RequestValidationError):
    # Never echo uploaded financial context, tokens, or API keys in validation responses.
    details = [{key: error[key] for key in ("loc", "msg", "type")} for error in exc.errors()]
    return FastJSONResponse(status_code=422, content={**err(4001, "字段校验失败，请检查必填项、金额和格式"), "detail": details})

_cors_origins = settings.cors_origin_list()
if _cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Accept", "Authorization", "Content-Type", "X-Request-Id", "X-HBS-Token"],
        max_age=600,
    )


@app.exception_handler(AppError)
async def app_error_handler(request, exc: AppError):  # type: ignore[no-untyped-def]
    return FastJSONResponse(
        status_code=_status_code_for_app_error(exc.code),
        content=err(exc.code, exc.message),
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "app_name": settings.app_name,
        "app_version": settings.app_version,
        "app_env": settings.app_env,
    }


app.include_router(api_router)
app.include_router(agent_router)

if settings.app_env == "local-web":
    from fastapi.middleware.trustedhost import TrustedHostMiddleware
    from app.api.security import local_web_router

    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])
    app.include_router(local_web_router)


_BACKEND_RESERVED_PREFIXES: tuple[str, ...] = (
    "api",
    "agent",
    "health",
    "docs",
    "redoc",
    "openapi.json",
    "_local",
)


def _resolve_frontend_file(full_path: str) -> Path:
    if frontend_dist_dir is None or frontend_index_file is None or not frontend_index_file.exists():
        raise HTTPException(status_code=404, detail="Not Found")

    requested_path = full_path.strip("/")
    if not requested_path:
        return frontend_index_file

    head = requested_path.split("/", 1)[0]
    if head in _BACKEND_RESERVED_PREFIXES:
        raise HTTPException(status_code=404, detail="Not Found")

    candidate = (frontend_dist_dir / requested_path).resolve()
    try:
        candidate.relative_to(frontend_dist_dir)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Not Found") from exc

    if candidate.is_file():
        return candidate
    if Path(requested_path).suffix:
        raise HTTPException(status_code=404, detail="Not Found")
    return frontend_index_file


@app.get("/", include_in_schema=False)
def serve_frontend_root() -> FileResponse:
    return FileResponse(_resolve_frontend_file(""))


@app.get("/{full_path:path}", include_in_schema=False)
def serve_frontend_app(full_path: str) -> FileResponse:
    target = _resolve_frontend_file(full_path)
    headers = (
        {"Cache-Control": "public, max-age=31536000, immutable"}
        if full_path.strip("/").startswith("assets/") and target != frontend_index_file
        else None
    )
    return FileResponse(target, headers=headers)
