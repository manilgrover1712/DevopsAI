"""Add permissions column to users

Revision ID: 0005_add_user_permissions
Revises: 0004_add_cost_reports
Create Date: 2026-06-05

"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0005_add_user_permissions"
down_revision = "0004_user_role_varchar"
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


def upgrade() -> None:
    bind = op.get_bind()
    with op.batch_alter_table("users") as batch_op:
        if not _has_column(bind, "users", "permissions"):
            batch_op.add_column(
                sa.Column("permissions", sa.JSON(), nullable=True)
            )


def downgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("permissions")
