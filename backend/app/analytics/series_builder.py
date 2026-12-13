from collections.abc import Callable
from datetime import date
from decimal import Decimal
from threading import RLock
from typing import Any

import orjson
from sqlalchemy import func
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import format_utc_iso_z
from app.models.daily_total import DailyTotal
from app.models.snapshot_daily import SnapshotDaily
from app.services.common import get_default_family
from app.services.snapshot_service import parse_snapshot_payload


_cache_lock = RLock()
_cache: dict[tuple, tuple[tuple, dict]] = {}
_response_cache: dict[tuple, tuple[tuple, bytes]] = {}
_CACHE_MAX_ENTRIES = 64


def _orjson_default(obj: Any) -> Any:
    if isinstance(obj, Decimal):
        return float(obj)
    raise TypeError(f"Type is not JSON serializable: {type(obj).__name__}")


def _compute_series_version(session: Session, family_id: int) -> tuple:
    dt_row = session.execute(
        select(
            func.max(DailyTotal.snapshot_date),
            func.count(DailyTotal.id),
            func.max(DailyTotal.generated_at),
        ).where(DailyTotal.family_id == family_id)
    ).one()
    # 仅查 (max(snapshot_date), count(*))，100% 命中 uq_snapshot_daily(family_id, snapshot_date)
    # 覆盖索引，绝不回表扫描几十 MB 的 snapshot_daily.payload_json 数据页！
    snap_row = session.execute(
        select(
            func.max(SnapshotDaily.snapshot_date),
            func.count(SnapshotDaily.snapshot_date),
        ).where(SnapshotDaily.family_id == family_id)
    ).one()
    return (
        str(dt_row[0]) if dt_row[0] is not None else "",
        int(dt_row[1] or 0),
        str(dt_row[2]) if dt_row[2] is not None else "",
        str(snap_row[0]) if snap_row[0] is not None else "",
        int(snap_row[1] or 0),
    )


def compute_analytics_version(session: Session, family_id: int) -> tuple:
    return _compute_series_version(session, family_id)


def clear_daily_series_cache() -> None:
    """测试用：清空 process-level cache 防跨用例污染。"""
    with _cache_lock:
        _cache.clear()
        _response_cache.clear()


def _evict_if_needed(store: dict) -> None:
    while len(store) > _CACHE_MAX_ENTRIES:
        oldest_key = next(iter(store))
        del store[oldest_key]


def get_or_build_cached_json(
    cache_key: tuple,
    version: tuple,
    builder: Callable[[], dict],
) -> bytes:
    with _cache_lock:
        cached = _response_cache.get(cache_key)
        if cached is not None and cached[0] == version:
            return cached[1]
        payload = builder()
        raw = orjson.dumps(payload, default=_orjson_default, option=orjson.OPT_NON_STR_KEYS)
        _response_cache[cache_key] = (version, raw)
        _evict_if_needed(_response_cache)
        return raw


def build_daily_totals_series(
    session: Session,
    window: int = 90,
    start_date: date | None = None,
    end_date: date | None = None,
    *,
    prefetched_version: tuple | None = None,
) -> dict:
    """Totals-only fast path reading directly from `daily_totals` without JSON parsing."""
    family = get_default_family(session)
    version = prefetched_version if prefetched_version is not None else _compute_series_version(session, family.id)
    dt_count, snap_count = version[1], version[4]

    # 如果测试/旧数据只写了 snapshot_daily 没同步写 daily_totals，透明回退到全量构建保证正确性。
    if dt_count < snap_count:
        full = build_daily_series(
            session, window=window, start_date=start_date, end_date=end_date, prefetched_version=version
        )
        return {
            "dates": full["dates"],
            "total_asset": full["total_asset"],
            "total_liability": full["total_liability"],
            "net_asset": full["net_asset"],
            "asset_series": {},
            "generated_at": full["generated_at"],
        }

    stmt = select(
        DailyTotal.snapshot_date,
        DailyTotal.total_asset,
        DailyTotal.total_liability,
        DailyTotal.net_asset,
    ).where(DailyTotal.family_id == family.id)
    if start_date is not None:
        stmt = stmt.where(DailyTotal.snapshot_date >= start_date)
    if end_date is not None:
        stmt = stmt.where(DailyTotal.snapshot_date <= end_date)
    stmt = stmt.order_by(DailyTotal.snapshot_date.desc())
    if start_date is None and end_date is None:
        stmt = stmt.limit(max(1, window))

    rows = list(session.execute(stmt).all())
    rows.reverse()

    return {
        "dates": [row[0].isoformat() for row in rows],
        "total_asset": [float(row[1]) for row in rows],
        "total_liability": [float(row[2]) for row in rows],
        "net_asset": [float(row[3]) for row in rows],
        "asset_series": {},
        "generated_at": format_utc_iso_z(),
    }


def build_daily_series(
    session: Session,
    window: int = 90,
    start_date: date | None = None,
    end_date: date | None = None,
    *,
    prefetched_version: tuple | None = None,
) -> dict:
    family = get_default_family(session)
    cache_key = (
        family.ledger_instance_uuid,
        family.id,
        window,
        start_date.isoformat() if start_date is not None else None,
        end_date.isoformat() if end_date is not None else None,
    )
    version = prefetched_version if prefetched_version is not None else _compute_series_version(session, family.id)
    with _cache_lock:
        cached = _cache.get(cache_key)
        if cached is not None and cached[0] == version:
            return cached[1]
        result = _build_daily_series_uncached(session, family.id, window, start_date, end_date)
        _cache[cache_key] = (version, result)
        _evict_if_needed(_cache)
        return result


def _build_daily_series_uncached(
    session: Session,
    family_id: int,
    window: int,
    start_date: date | None,
    end_date: date | None,
) -> dict:
    stmt = (
        select(SnapshotDaily.snapshot_date, SnapshotDaily.payload_json)
        .where(SnapshotDaily.family_id == family_id)
    )
    if start_date is not None:
        stmt = stmt.where(SnapshotDaily.snapshot_date >= start_date)
    if end_date is not None:
        stmt = stmt.where(SnapshotDaily.snapshot_date <= end_date)
    stmt = stmt.order_by(SnapshotDaily.snapshot_date.desc())
    if start_date is None and end_date is None:
        stmt = stmt.limit(max(1, window))

    rows = list(session.execute(stmt).all())
    rows.reverse()

    dates: list[str] = []
    total_asset: list[float] = []
    total_liability: list[float] = []
    net_asset: list[float] = []
    per_asset: dict[str, list[float | None]] = {}

    for index, (snap_date, payload_json) in enumerate(rows):
        payload = parse_snapshot_payload(payload_json)
        dates.append(snap_date.isoformat())
        totals = payload.get("totals", {})
        total_asset.append(float(totals.get("total_asset", 0.0)))
        total_liability.append(float(totals.get("total_liability", 0.0)))
        net_asset.append(float(totals.get("net_asset", 0.0)))

        day_asset_totals: dict[str, float] = {}
        for item in payload.get("holdings", []):
            if item.get("type") != "asset":
                continue
            name = item.get("name") or f"asset_{item.get('id')}"
            day_asset_totals[name] = day_asset_totals.get(name, 0.0) + float(item.get("amount_base", 0.0))

        for name, amount_base in day_asset_totals.items():
            series = per_asset.get(name)
            if series is None:
                series = [None] * index
                per_asset[name] = series
            series.append(amount_base)

        for name, values in per_asset.items():
            if len(values) == index:
                values.append(None)

    return {
        "dates": dates,
        "total_asset": total_asset,
        "total_liability": total_liability,
        "net_asset": net_asset,
        "asset_series": per_asset,
        "generated_at": format_utc_iso_z(),
    }
