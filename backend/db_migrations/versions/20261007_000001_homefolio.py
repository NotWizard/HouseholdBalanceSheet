"""Cashflow estimates and confirmed import drafts; legacy storage identifiers stay unchanged."""
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

revision = "20261007_000001"
down_revision = "20260526_000001"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("family", sa.Column("ledger_instance_uuid", sa.String(36), nullable=False, server_default=""))
    connection = op.get_bind()
    for family_id in connection.execute(sa.text("SELECT id FROM family")).scalars():
        connection.execute(sa.text("UPDATE family SET ledger_instance_uuid=:uuid WHERE id=:id"), {"uuid": str(uuid4()), "id": family_id})
    op.create_table("cashflow_category",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("family_id", sa.Integer, sa.ForeignKey("family.id"), nullable=False),
        sa.Column("direction", sa.String(10), nullable=False), sa.Column("name", sa.String(100), nullable=False),
        sa.Column("active", sa.Boolean, nullable=False), sa.UniqueConstraint("family_id", "direction", "name"))
    op.create_index("ix_cashflow_category_family_id", "cashflow_category", ["family_id"])
    op.create_table("cashflow_item",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("family_id", sa.Integer, sa.ForeignKey("family.id"), nullable=False),
        sa.Column("member_id", sa.Integer, sa.ForeignKey("member.id"), nullable=False),
        sa.Column("category_id", sa.Integer, sa.ForeignKey("cashflow_category.id"), nullable=False),
        sa.Column("direction", sa.String(10), nullable=False), sa.Column("name", sa.String(200), nullable=False),
        sa.Column("currency", sa.String(10), nullable=False), sa.Column("amount_original", sa.Numeric(20, 6), nullable=False),
        sa.Column("frequency_unit", sa.String(10), nullable=False), sa.Column("interval", sa.Integer, nullable=False),
        sa.Column("effective_from", sa.Date), sa.Column("effective_to", sa.Date), sa.Column("one_off_date", sa.Date),
        sa.Column("status", sa.String(10), nullable=False), sa.Column("note", sa.String(2000), nullable=False),
        sa.Column("source", sa.String(10), nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False), sa.Column("updated_at", sa.DateTime, nullable=False),
        sa.CheckConstraint("direction in ('income','expense')"),
        sa.CheckConstraint("amount_original > 0 and interval > 0"),
        sa.CheckConstraint("frequency_unit in ('once','day','week','month','year')"),
        sa.CheckConstraint("status in ('active','paused','ended')"))
    for key in ("family_id", "member_id"):
        op.create_index(f"ix_cashflow_item_{key}", "cashflow_item", [key])
    op.create_table("ai_provider",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("family_id", sa.Integer, sa.ForeignKey("family.id"), nullable=False),
        sa.Column("name", sa.String(100), nullable=False), sa.Column("provider", sa.String(20), nullable=False),
        sa.Column("protocol", sa.String(20), nullable=False), sa.Column("base_url", sa.String(1000), nullable=False),
        sa.Column("model", sa.String(200), nullable=False),
        *[sa.Column(key, sa.Boolean, nullable=False) for key in ("allow_local_http", "is_default", "text_verified", "image_verified")])
    op.create_index("ix_ai_provider_family_id", "ai_provider", ["family_id"])
    op.create_table("import_batch",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("family_id", sa.Integer, sa.ForeignKey("family.id"), nullable=False),
        sa.Column("domain", sa.String(10), nullable=False), sa.Column("source", sa.String(10), nullable=False),
        sa.Column("filename", sa.String(200), nullable=False), sa.Column("status", sa.String(20), nullable=False),
        sa.Column("revision", sa.Integer, nullable=False), sa.Column("records", sa.JSON, nullable=False),
        sa.Column("preview", sa.JSON), sa.Column("result", sa.JSON), sa.Column("error", sa.String(2000)),
        sa.Column("idempotency_key", sa.String(100)),
        sa.Column("created_at", sa.DateTime, nullable=False), sa.Column("updated_at", sa.DateTime, nullable=False),
        sa.UniqueConstraint("family_id", "idempotency_key"))
    op.create_index("ix_import_batch_family_id", "import_batch", ["family_id"])
    op.create_table("import_change",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("batch_id", sa.String(36), sa.ForeignKey("import_batch.id"), nullable=False),
        sa.Column("domain", sa.String(10), nullable=False), sa.Column("entity_id", sa.Integer, nullable=False),
        sa.Column("before", sa.JSON), sa.Column("after", sa.JSON, nullable=False), sa.Column("evidence", sa.JSON, nullable=False))
    op.create_index("ix_import_change_batch_id", "import_change", ["batch_id"])


def downgrade():
    for name in ("import_change", "import_batch", "ai_provider", "cashflow_item", "cashflow_category"):
        op.drop_table(name)
    op.drop_column("family", "ledger_instance_uuid")
