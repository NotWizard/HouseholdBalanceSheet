"""Performance composite indexes and redundant left-prefix index cleanup.

Revision ID: 20261213_000001
Revises: 20261007_000001
Create Date: 2026-12-13 00:10:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "20261213_000001"
down_revision = "20261007_000001"
branch_labels = None
depends_on = None

NEW_INDEXES: tuple[tuple[str, str, list[str]], ...] = (
    ("ix_fx_rate_daily_base_quote_date", "fx_rate_daily", ["base_currency", "quote_currency", "rate_date"]),
    ("ix_holding_item_family_created", "holding_item", ["family_id", "created_at"]),
    ("ix_snapshot_event_family_at", "snapshot_event", ["family_id", "snapshot_at"]),
    ("ix_cashflow_item_family_updated", "cashflow_item", ["family_id", "updated_at", "id"]),
    ("ix_import_batch_family_created", "import_batch", ["family_id", "created_at"]),
    ("ix_import_batch_status", "import_batch", ["status"]),
    ("ix_import_log_family_created", "import_log", ["family_id", "created_at"]),
    ("ix_member_family_created", "member", ["family_id", "created_at"]),
)

REDUNDANT_INDEXES: tuple[tuple[str, str, list[str]], ...] = (
    ("ix_holding_item_family_id", "holding_item", ["family_id"]),
    ("ix_holding_item_updated_at", "holding_item", ["updated_at"]),
    ("ix_snapshot_daily_family_id", "snapshot_daily", ["family_id"]),
    ("ix_snapshot_daily_snapshot_date", "snapshot_daily", ["snapshot_date"]),
    ("ix_daily_totals_family_id", "daily_totals", ["family_id"]),
    ("ix_fx_rate_daily_rate_date", "fx_rate_daily", ["rate_date"]),
    ("ix_cashflow_category_family_id", "cashflow_category", ["family_id"]),
    ("ix_import_batch_family_id", "import_batch", ["family_id"]),
)


def _existing_index_names(table_name: str) -> set[str]:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table(table_name):
        return set()
    return {idx["name"] for idx in inspector.get_indexes(table_name) if idx.get("name")}


def upgrade() -> None:
    for index_name, table_name, columns in NEW_INDEXES:
        if index_name not in _existing_index_names(table_name):
            op.create_index(index_name, table_name, columns)

    for index_name, table_name, _columns in REDUNDANT_INDEXES:
        if index_name in _existing_index_names(table_name):
            op.drop_index(index_name, table_name=table_name)


def downgrade() -> None:
    for index_name, table_name, columns in REDUNDANT_INDEXES:
        if index_name not in _existing_index_names(table_name):
            op.create_index(index_name, table_name, columns)

    for index_name, table_name, _columns in NEW_INDEXES:
        if index_name in _existing_index_names(table_name):
            op.drop_index(index_name, table_name=table_name)
