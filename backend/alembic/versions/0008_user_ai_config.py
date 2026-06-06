"""Add user_ai_configs table for per-user AI provider configuration

Revision ID: 0008_user_ai_config
Revises: 0005_add_user_permissions
Create Date: 2026-06-06

"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0008_user_ai_config"
down_revision = "0005_add_user_permissions"
branch_labels = None
depends_on = None


def _has_table(bind, table: str) -> bool:
    row = bind.execute(
        sa.text(
            """
            SELECT 1
            FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = :t
            """
        ),
        {"t": table},
    ).fetchone()
    return bool(row)


def upgrade() -> None:
    bind = op.get_bind()
    if not _has_table(bind, "user_ai_configs"):
        op.create_table(
            "user_ai_configs",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column(
                "user_id",
                sa.Integer(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("provider", sa.String(length=50), nullable=False),
            sa.Column("model_name", sa.String(length=200), nullable=False),
            sa.Column("base_url", sa.String(length=500), nullable=True),
            sa.Column("api_key_enc", sa.Text(), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
            ),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("user_id", name="uq_user_ai_configs_user_id"),
        )
        op.create_index("ix_user_ai_configs_id", "user_ai_configs", ["id"])
        # Note: no separate index needed for user_id — the UniqueConstraint above already creates one


def downgrade() -> None:
    op.drop_index("ix_user_ai_configs_id", table_name="user_ai_configs")
    op.drop_table("user_ai_configs")
