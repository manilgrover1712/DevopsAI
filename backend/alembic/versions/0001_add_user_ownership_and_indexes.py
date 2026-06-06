"""Add user ownership for logs/incidents

Revision ID: 0001_add_user_ownership
Revises: 
Create Date: 2026-05-15

"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0001_add_user_ownership"
down_revision = None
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
    # logs.user_id
    with op.batch_alter_table("logs") as batch_op:
        if not _has_column(bind, "logs", "user_id"):
            batch_op.add_column(sa.Column("user_id", sa.Integer(), nullable=True))
        if not _has_index(bind, "ix_logs_user_id"):
            batch_op.create_index("ix_logs_user_id", ["user_id"])
        try:
            batch_op.create_foreign_key(
                "fk_logs_user_id_users", "users", ["user_id"], ["id"]
            )
        except Exception:
            pass

    # incidents.user_id
    with op.batch_alter_table("incidents") as batch_op:
        if not _has_column(bind, "incidents", "user_id"):
            batch_op.add_column(sa.Column("user_id", sa.Integer(), nullable=True))
        if not _has_index(bind, "ix_incidents_user_id"):
            batch_op.create_index("ix_incidents_user_id", ["user_id"])
        try:
            batch_op.create_foreign_key(
                "fk_incidents_user_id_users", "users", ["user_id"], ["id"]
            )
        except Exception:
            pass


def downgrade() -> None:
    with op.batch_alter_table("incidents") as batch_op:
        batch_op.drop_constraint("fk_incidents_user_id_users", type_="foreignkey")
        batch_op.drop_index("ix_incidents_user_id")
        batch_op.drop_column("user_id")

    with op.batch_alter_table("logs") as batch_op:
        batch_op.drop_constraint("fk_logs_user_id_users", type_="foreignkey")
        batch_op.drop_index("ix_logs_user_id")
        batch_op.drop_column("user_id")
