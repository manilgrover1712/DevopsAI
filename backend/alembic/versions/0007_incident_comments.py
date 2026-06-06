"""Add incident_comments table for comments and activity timeline

Revision ID: 0007_incident_comments
Revises: 0005_add_user_permissions
Create Date: 2026-06-06

"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0007_incident_comments"
down_revision = "0005_add_user_permissions"
branch_labels = None
depends_on = None


def _table_exists(bind, table: str) -> bool:
    row = bind.execute(
        sa.text(
            """
            SELECT 1
            FROM information_schema.tables
            WHERE table_schema='public' AND table_name=:t
            """
        ),
        {"t": table},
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

    if not _table_exists(bind, "incident_comments"):
        op.create_table(
            "incident_comments",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("incident_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=True),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("comment_type", sa.String(20), nullable=True, server_default="user"),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=True,
            ),
            sa.ForeignKeyConstraint(
                ["incident_id"],
                ["incidents.id"],
                ondelete="CASCADE",
            ),
            sa.ForeignKeyConstraint(
                ["user_id"],
                ["users.id"],
                ondelete="SET NULL",
            ),
            sa.PrimaryKeyConstraint("id"),
        )

    if not _has_index(bind, "ix_incident_comments_id"):
        op.create_index(
            "ix_incident_comments_id", "incident_comments", ["id"], unique=False
        )
    if not _has_index(bind, "ix_incident_comments_incident_id"):
        op.create_index(
            "ix_incident_comments_incident_id",
            "incident_comments",
            ["incident_id"],
            unique=False,
        )


def downgrade() -> None:
    op.drop_index("ix_incident_comments_incident_id", table_name="incident_comments")
    op.drop_index("ix_incident_comments_id", table_name="incident_comments")
    op.drop_table("incident_comments")
