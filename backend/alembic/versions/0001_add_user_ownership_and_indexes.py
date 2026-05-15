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


def upgrade() -> None:
    # logs.user_id
    with op.batch_alter_table("logs") as batch_op:
        batch_op.add_column(sa.Column("user_id", sa.Integer(), nullable=True))
        batch_op.create_index("ix_logs_user_id", ["user_id"])
        batch_op.create_foreign_key(
            "fk_logs_user_id_users", "users", ["user_id"], ["id"]
        )

    # incidents.user_id
    with op.batch_alter_table("incidents") as batch_op:
        batch_op.add_column(sa.Column("user_id", sa.Integer(), nullable=True))
        batch_op.create_index("ix_incidents_user_id", ["user_id"])
        batch_op.create_foreign_key(
            "fk_incidents_user_id_users", "users", ["user_id"], ["id"]
        )


def downgrade() -> None:
    with op.batch_alter_table("incidents") as batch_op:
        batch_op.drop_constraint("fk_incidents_user_id_users", type_="foreignkey")
        batch_op.drop_index("ix_incidents_user_id")
        batch_op.drop_column("user_id")

    with op.batch_alter_table("logs") as batch_op:
        batch_op.drop_constraint("fk_logs_user_id_users", type_="foreignkey")
        batch_op.drop_index("ix_logs_user_id")
        batch_op.drop_column("user_id")

