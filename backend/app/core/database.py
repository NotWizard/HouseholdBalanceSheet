from collections.abc import Generator
from threading import Lock

import orjson
from sqlalchemy import event
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.orm import Session
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def _json_serializer(value: object) -> str:
    return orjson.dumps(value, default=str).decode("utf-8")


settings = get_settings()
connect_args: dict[str, bool] = {}
if settings.database_url.startswith("sqlite"):
    connect_args["check_same_thread"] = False

engine = create_engine(
    settings.database_url,
    connect_args=connect_args,
    json_serializer=_json_serializer,
    json_deserializer=orjson.loads,
    future=True,
)
SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
    class_=Session,
)


if settings.database_url.startswith("sqlite"):
    _wal_lock = Lock()
    _wal_configured = False
    _is_memory_sqlite = ":memory:" in settings.database_url

    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):  # type: ignore[no-untyped-def]
        global _wal_configured
        cursor = dbapi_connection.cursor()
        # WAL 模式持久化在数据库头中，仅需在首次建连时设置一次，避免每次新连接都做锁检测
        if not _is_memory_sqlite and not _wal_configured:
            with _wal_lock:
                if not _wal_configured:
                    cursor.execute("PRAGMA journal_mode=WAL;")
                    _wal_configured = True
        # 5 秒 busy timeout：缓解 scheduler + http 并发写引起的 SQLITE_BUSY
        cursor.execute("PRAGMA busy_timeout=5000;")
        # synchronous=NORMAL 在 WAL 模式下是推荐组合：保留崩溃安全的同时减少 fsync 频次
        cursor.execute("PRAGMA synchronous=NORMAL;")
        cursor.execute("PRAGMA foreign_keys=ON;")
        # 性能 PRAGMA：临时排序驻留内存、32MB 页缓存、256MB 内存映射读
        cursor.execute("PRAGMA temp_store=MEMORY;")
        cursor.execute("PRAGMA cache_size=-32000;")
        if not _is_memory_sqlite:
            cursor.execute("PRAGMA mmap_size=268435456;")
        cursor.close()


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
