"""Add aws_profile to cost_reports

Revision ID: 0003_cost_reports_aws_profile
Revises: 0002_cost_reports_phase2
Create Date: 2026-05-15

"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0003_cost_reports_aws_profile"
down_revision = "0002_cost_reports_phase2"
branch_labels = None
depends_on = None


def _has_column(bind, table: str, column: str) -> bool:
    row = bind.execute(
        sa.text(
            """
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema='public' AND table_name=:t AND column_name=:c
            """
        ),
        {"t": table, "c": column},
    ).fetchone()
    return bool(row)


def _has_index(bind, index_name: str) -> bool:
    row = bind.execute(
        sa.text(
            """
            SELECT 1 FROM pg_indexes
            WHERE schemaname='public' AND indexname=:i
            """
        ),
        {"i": index_name},
    ).fetchone()
    return bool(row)


def upgrade() -> None:
    bind = op.get_bind()
    with op.batch_alter_table("cost_reports") as batch_op:
        if not _has_column(bind, "cost_reports", "aws_profile"):
            batch_op.add_column(sa.Column("aws_profile", sa.String(), nullable=True))
        if not _has_index(bind, "ix_cost_reports_aws_profile"):
            batch_op.create_index("ix_cost_reports_aws_profile", ["aws_profile"])


def downgrade() -> None:
    with op.batch_alter_table("cost_reports") as batch_op:
        batch_op.drop_index("ix_cost_reports_aws_profile")
        batch_op.drop_column("aws_profile")
