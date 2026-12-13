"""Regression and invariant tests for backend performance optimizations."""
from datetime import date
from decimal import Decimal
import json
import math
import sqlite3
import sys

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.analytics.correlation import compute_correlation
from app.analytics.series_builder import clear_daily_series_cache
from app.core.database import SessionLocal
from app.main import app
from app.models.daily_total import DailyTotal
from app.models.snapshot_daily import SnapshotDaily
from app.services.common import get_default_family
from app.services.schema_migration import HEAD_REVISION, run_database_migrations


def _reference_pearson(a: list[float | None], b: list[float | None]) -> float | None:
    ra, rb = [], []
    for i in range(1, len(a)):
        pa, ca, pb, cb = a[i - 1], a[i], b[i - 1], b[i]
        if pa is None or ca is None or pb is None or cb is None or pa <= 0 or pb <= 0:
            continue
        ra.append(ca / pa - 1.0)
        rb.append(cb / pb - 1.0)
    if len(ra) < 2:
        return None
    mx, my = sum(ra) / len(ra), sum(rb) / len(rb)
    cov = sum((x - mx) * (y - my) for x, y in zip(ra, rb))
    vx = sum((x - mx) ** 2 for x in ra)
    vy = sum((y - my) ** 2 for y in rb)
    if vx <= 0 or vy <= 0:
        return None
    return cov / math.sqrt(vx * vy)


def test_correlation_fast_math_matches_reference_pearson_and_is_symmetric():
    series = {
        "A": [100.0, 102.0, 101.0, 105.0, 108.0, 107.0],
        "B": [50.0, 52.0, 51.0, 54.0, 55.0, 56.0],
        "C_sparse": [200.0, None, 210.0, 215.0, 220.0, 218.0],
        "D_const": [10.0, 10.0, 10.0, 10.0, 10.0, 10.0],
        "E_short": [None, None, None, None, 100.0, 105.0],
    }
    res = compute_correlation(series)
    assets = res["assets"]
    matrix = res["matrix"]
    for i, ai in enumerate(assets):
        assert matrix[i][i] == 1.0
        for j, aj in enumerate(assets):
            assert matrix[i][j] == matrix[j][i]
            if i == j:
                continue
            ref = _reference_pearson(series[ai], series[aj])
            if ref is None:
                assert matrix[i][j] is None
            else:
                assert matrix[i][j] is not None
                assert abs(matrix[i][j] - ref) < 1e-12


def test_trend_include_assets_false_uses_daily_totals_and_falls_back_cleanly():
    clear_daily_series_cache()
    with SessionLocal() as session:
        family = get_default_family(session)
        session.query(SnapshotDaily).delete()
        session.query(DailyTotal).delete()
        for day_num, asset_val, liab_val in [(1, 1000.0, 200.0), (2, 1200.0, 150.0)]:
            d = date(2026, 4, day_num)
            payload = {
                "schema_version": 2,
                "totals": {
                    "total_asset": asset_val,
                    "total_liability": liab_val,
                    "net_asset": asset_val - liab_val,
                },
                "holdings": [
                    {"id": 1, "name": "现金", "type": "asset", "amount_base": asset_val},
                ],
            }
            session.add(SnapshotDaily(family_id=family.id, snapshot_date=d, payload_json=json.dumps(payload)))
            session.add(
                DailyTotal(
                    family_id=family.id,
                    snapshot_date=d,
                    total_asset=Decimal(str(asset_val)),
                    total_liability=Decimal(str(liab_val)),
                    net_asset=Decimal(str(asset_val - liab_val)),
                )
            )
        session.commit()

    with TestClient(app) as client:
        full = client.get("/api/v1/analytics/trend?start_date=2026-04-01&end_date=2026-04-02").json()["data"]
        slim = client.get("/api/v1/analytics/trend?start_date=2026-04-01&end_date=2026-04-02&include_assets=false").json()["data"]
        assert slim["dates"] == full["dates"] == ["2026-04-01", "2026-04-02"]
        assert slim["total_asset"] == full["total_asset"] == [1000.0, 1200.0]
        assert slim["total_liability"] == full["total_liability"] == [200.0, 150.0]
        assert slim["net_asset"] == full["net_asset"] == [800.0, 1050.0]
        assert full["asset_series"] == {"现金": [1000.0, 1200.0]}
        assert slim["asset_series"] == {}

        # Remove daily_totals rows to ensure transparent fallback to SnapshotDaily
        with SessionLocal() as session:
            session.query(DailyTotal).delete()
            session.commit()
        fallback = client.get("/api/v1/analytics/trend?start_date=2026-04-01&end_date=2026-04-02&include_assets=false").json()["data"]
        assert fallback["net_asset"] == [800.0, 1050.0]
        assert fallback["asset_series"] == {}


def test_schema_migration_fast_path_skips_alembic_when_at_head(tmp_path, monkeypatch):
    db_file = tmp_path / "at_head.db"
    conn = sqlite3.connect(db_file)
    try:
        conn.execute("CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL)")
        conn.execute("INSERT INTO alembic_version (version_num) VALUES (?)", (HEAD_REVISION,))
        conn.commit()
    finally:
        conn.close()

    # Poison alembic import so any non-fast-path call fails immediately.
    monkeypatch.setitem(sys.modules, "alembic", None)
    monkeypatch.setitem(sys.modules, "alembic.command", None)
    monkeypatch.setitem(sys.modules, "alembic.config", None)

    run_database_migrations(f"sqlite:///{db_file}")


def test_perf_indexes_migration_eliminates_fx_temp_btree(tmp_path, monkeypatch):
    from app.core.config import get_settings

    db_file = tmp_path / "migrated.db"
    url = f"sqlite:///{db_file}"
    monkeypatch.setattr(get_settings(), "database_url", url)
    run_database_migrations(url)

    eng = create_engine(url, future=True)
    try:
        with eng.connect() as conn:
            plan_rows = conn.execute(
                text(
                    "EXPLAIN QUERY PLAN "
                    "SELECT * FROM fx_rate_daily "
                    "WHERE base_currency = 'CNY' AND quote_currency = 'USD' AND rate_date <= '2026-12-12' "
                    "ORDER BY rate_date DESC LIMIT 1"
                )
            ).all()
            plan_text = " ".join(str(row[-1]) for row in plan_rows)
            assert "ix_fx_rate_daily_base_quote_date" in plan_text
            assert "TEMP B-TREE" not in plan_text
    finally:
        eng.dispose()
