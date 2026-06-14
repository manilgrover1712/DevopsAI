"""Extend cost_reports for Phase 2 AWS cost optimization

Revision ID: 0002_cost_reports_phase2
Revises: 0001_add_user_ownership
Create Date: 2026-05-15

"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0002_cost_reports_phase2"
down_revision = "0001_add_user_ownership"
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
        if not _has_column(bind, "cost_reports", "user_id"):
            batch_op.add_column(sa.Column("user_id", sa.Integer(), nullable=True))
        if not _has_column(bind, "cost_reports", "scan_id"):
            batch_op.add_column(sa.Column("scan_id", sa.String(), nullable=True))
        if not _has_column(bind, "cost_reports", "resource_id"):
            batch_op.add_column(sa.Column("resource_id", sa.String(), nullable=True))
        if not _has_column(bind, "cost_reports", "resource_type"):
            batch_op.add_column(sa.Column("resource_type", sa.String(), nullable=True))
        if not _has_column(bind, "cost_reports", "region"):
            batch_op.add_column(sa.Column("region", sa.String(), nullable=True))
        if not _has_column(bind, "cost_reports", "finding_type"):
            batch_op.add_column(sa.Column("finding_type", sa.String(), nullable=True))

        if not _has_index(bind, "ix_cost_reports_user_id"):
            batch_op.create_index("ix_cost_reports_user_id", ["user_id"])
        if not _has_index(bind, "ix_cost_reports_scan_id"):
            batch_op.create_index("ix_cost_reports_scan_id", ["scan_id"])

        # Create FK if column exists and FK doesn't.
        if _has_column(bind, "cost_reports", "user_id"):
            try:
                batch_op.create_foreign_key(
                    "fk_cost_reports_user_id_users", "users", ["user_id"], ["id"]
                )
            except Exception:
                pass


def downgrade() -> None:
    with op.batch_alter_table("cost_reports") as batch_op:
        batch_op.drop_constraint("fk_cost_reports_user_id_users", type_="foreignkey")
        batch_op.drop_index("ix_cost_reports_scan_id")
        batch_op.drop_index("ix_cost_reports_user_id")
        batch_op.drop_column("finding_type")
        batch_op.drop_column("region")
        batch_op.drop_column("resource_type")
        batch_op.drop_column("resource_id")
        batch_op.drop_column("scan_id")
        batch_op.drop_column("user_id")
