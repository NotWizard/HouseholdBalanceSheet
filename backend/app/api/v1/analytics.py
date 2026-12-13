from datetime import date

from fastapi import APIRouter
from fastapi import Depends
from fastapi import Query
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.analytics.correlation import compute_correlation
from app.analytics.currency_overview import build_currency_overview
from app.analytics.rebalance import compute_rebalance_items
from app.analytics.sankey_builder import build_sankey
from app.analytics.series_builder import build_daily_series
from app.analytics.series_builder import build_daily_totals_series
from app.analytics.series_builder import compute_analytics_version
from app.analytics.series_builder import get_or_build_cached_json
from app.analytics.volatility import compute_volatility
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.response import ok
from app.core.timezone import business_today
from app.models.member import Member
from app.services.common import get_default_family
from app.services.settings_service import SettingsService
from app.services.snapshot_service import parse_snapshot_payload
from app.services.snapshot_service import SnapshotService

router = APIRouter()


def _validate_date_range(start_date: date | None, end_date: date | None) -> None:
    if start_date is not None and end_date is not None and start_date > end_date:
        raise AppError(4002, "开始日期不能晚于结束日期")


def _load_series(
    db: Session,
    window: int,
    start_date: date | None,
    end_date: date | None,
) -> dict:
    _validate_date_range(start_date, end_date)
    return build_daily_series(db, window=window, start_date=start_date, end_date=end_date)


def _load_latest_snapshot(
    db: Session,
    start_date: date | None,
    end_date: date | None,
):
    _validate_date_range(start_date, end_date)
    return SnapshotService.get_latest_daily_snapshot(db, start_date=start_date, end_date=end_date)


@router.get("/date-bounds")
def get_date_bounds(db: Session = Depends(get_db)):
    today = business_today(db)
    earliest = SnapshotService.get_earliest_holding_business_date(db) or SnapshotService.get_earliest_daily_snapshot_date(db)
    return ok(
        {
            "start_date": (earliest or today).isoformat(),
            "end_date": today.isoformat(),
        }
    )


@router.get("/trend")
def get_trend(
    window: int = Query(default=90, ge=1, le=3650),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    include_assets: bool = Query(default=True),
    db: Session = Depends(get_db),
):
    _validate_date_range(start_date, end_date)
    family = get_default_family(db)
    version = compute_analytics_version(db, family.id)
    cache_key = (
        "trend",
        family.ledger_instance_uuid,
        family.id,
        window,
        start_date.isoformat() if start_date else None,
        end_date.isoformat() if end_date else None,
        include_assets,
    )
    raw = get_or_build_cached_json(
        cache_key,
        version,
        lambda: ok(
            build_daily_series(db, window=window, start_date=start_date, end_date=end_date, prefetched_version=version)
            if include_assets
            else build_daily_totals_series(db, window=window, start_date=start_date, end_date=end_date, prefetched_version=version)
        ),
    )
    return Response(content=raw, media_type="application/json")


@router.get("/volatility")
def get_volatility(
    window: int = Query(default=90, ge=2, le=3650),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _validate_date_range(start_date, end_date)
    family = get_default_family(db)
    version = compute_analytics_version(db, family.id)
    cache_key = (
        "volatility",
        family.ledger_instance_uuid,
        family.id,
        window,
        start_date.isoformat() if start_date else None,
        end_date.isoformat() if end_date else None,
    )
    raw = get_or_build_cached_json(
        cache_key,
        version,
        lambda: ok(compute_volatility(build_daily_series(db, window=window, start_date=start_date, end_date=end_date, prefetched_version=version)["asset_series"])),
    )
    return Response(content=raw, media_type="application/json")


@router.get("/correlation")
def get_correlation(
    window: int = Query(default=90, ge=2, le=3650),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _validate_date_range(start_date, end_date)
    family = get_default_family(db)
    version = compute_analytics_version(db, family.id)
    cache_key = (
        "correlation",
        family.ledger_instance_uuid,
        family.id,
        window,
        start_date.isoformat() if start_date else None,
        end_date.isoformat() if end_date else None,
    )
    raw = get_or_build_cached_json(
        cache_key,
        version,
        lambda: ok(compute_correlation(build_daily_series(db, window=window, start_date=start_date, end_date=end_date, prefetched_version=version)["asset_series"])),
    )
    return Response(content=raw, media_type="application/json")


@router.get("/sankey")
def get_sankey(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _validate_date_range(start_date, end_date)
    family = get_default_family(db)
    member_rows = list(db.execute(select(Member.id, Member.name).where(Member.family_id == family.id).order_by(Member.id)).all())
    member_sig = tuple(member_rows)
    version = (compute_analytics_version(db, family.id), member_sig)
    cache_key = (
        "sankey",
        family.ledger_instance_uuid,
        family.id,
        start_date.isoformat() if start_date else None,
        end_date.isoformat() if end_date else None,
    )

    def _compute() -> dict:
        latest = _load_latest_snapshot(db, start_date, end_date)
        if latest is None:
            return ok({"nodes": [], "links": []})
        payload = parse_snapshot_payload(latest.payload_json)
        name_map = {mid: name for mid, name in member_rows}
        return ok(build_sankey(payload.get("holdings", []), name_map))

    return Response(content=get_or_build_cached_json(cache_key, version, _compute), media_type="application/json")


@router.get("/rebalance")
def get_rebalance(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _validate_date_range(start_date, end_date)
    family = get_default_family(db)
    settings = SettingsService.get_settings(db)
    member_rows = list(db.execute(select(Member.id, Member.name).where(Member.family_id == family.id).order_by(Member.id)).all())
    version = (compute_analytics_version(db, family.id), float(settings.rebalance_threshold_pct), tuple(member_rows))
    cache_key = (
        "rebalance",
        family.ledger_instance_uuid,
        family.id,
        start_date.isoformat() if start_date else None,
        end_date.isoformat() if end_date else None,
    )

    def _compute() -> dict:
        latest = _load_latest_snapshot(db, start_date, end_date)
        if latest is None:
            return ok(compute_rebalance_items([], threshold_pct=0))
        payload = parse_snapshot_payload(latest.payload_json)
        data = compute_rebalance_items(
            payload.get("holdings", []),
            threshold_pct=settings.rebalance_threshold_pct,
        )
        member_name_by_id = {mid: name for mid, name in member_rows}
        for row in [*data["allocations"], *data["items"]]:
            member_id = row.get("member_id")
            row["member_name"] = (
                member_name_by_id.get(member_id, f"成员 {member_id}")
                if member_id is not None
                else "家庭"
            )
        return ok(data)

    return Response(content=get_or_build_cached_json(cache_key, version, _compute), media_type="application/json")


@router.get("/currency-overview")
def get_currency_overview(db: Session = Depends(get_db)):
    family = get_default_family(db)
    version = compute_analytics_version(db, family.id)
    cache_key = ("currency-overview", family.ledger_instance_uuid, family.id)

    def _compute() -> dict:
        latest = SnapshotService.get_latest_daily_snapshot(db)
        if latest is None:
            return ok({"currencies": [], "details": {}})
        payload = parse_snapshot_payload(latest.payload_json)
        if not payload.get("holdings"):
            return ok({"currencies": [], "details": {}})
        return ok(build_currency_overview(payload.get("holdings", [])))

    return Response(content=get_or_build_cached_json(cache_key, version, _compute), media_type="application/json")
