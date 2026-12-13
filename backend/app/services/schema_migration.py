from __future__ import annotations

from pathlib import Path
import sqlite3
import sys

from sqlalchemy import create_engine
from sqlalchemy import inspect


BASELINE_REVISION = "20260331_000001"
HEAD_REVISION = "20261213_000001"
MANAGED_TABLES = {
    "category",
    "family",
    "fx_rate_daily",
    "holding_item",
    "import_log",
    "member",
    "settings",
    "snapshot_daily",
    "snapshot_event",
}


def _resolve_runtime_root() -> Path:
    if getattr(sys, "frozen", False):
        meipass = getattr(sys, "_MEIPASS", None)
        if meipass:
            return Path(meipass)
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parents[2]


def resolve_migration_paths() -> tuple[Path, Path]:
    runtime_root = _resolve_runtime_root()
    return runtime_root / "alembic.ini", runtime_root / "db_migrations"


def _is_at_head_revision(database_url: str) -> bool:
    if not database_url.startswith("sqlite:///") or ":memory:" in database_url:
        return False

    db_path = Path(database_url.removeprefix("sqlite:///"))
    if not db_path.is_file():
        return False

    try:
        conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=1.0)
        try:
            rows = [row[0] for row in conn.execute("SELECT version_num FROM alembic_version").fetchall()]
            return rows == [HEAD_REVISION]
        finally:
            conn.close()
    except sqlite3.Error:
        return False


def should_stamp_legacy_schema(database_url: str) -> bool:
    engine = create_engine(database_url, future=True)
    try:
        inspector = inspect(engine)
        table_names = set(inspector.get_table_names())
    finally:
        engine.dispose()

    return "alembic_version" not in table_names and bool(table_names & MANAGED_TABLES)


def run_database_migrations(database_url: str) -> None:
    # Fast-path：如果数据库已经在最新 HEAD 版本，直接跳过 alembic/Mako 导入与额外连接池创建。
    if _is_at_head_revision(database_url):
        return

    try:
        from alembic import command
        from alembic.config import Config
    except ModuleNotFoundError as exc:
        raise RuntimeError(
            "缺少 Alembic 依赖，请先执行 `pip install -r backend/requirements.txt`。"
        ) from exc

    config_path, script_location = resolve_migration_paths()
    config = Config(str(config_path))
    config.set_main_option("script_location", str(script_location))
    config.set_main_option("sqlalchemy.url", database_url)

    if should_stamp_legacy_schema(database_url):
        command.stamp(config, BASELINE_REVISION)

    command.upgrade(config, "head")
