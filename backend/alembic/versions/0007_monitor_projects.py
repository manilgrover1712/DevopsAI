"""Add monitor_projects table and project_id to endpoint_monitors

Revision ID: 0007_monitor_projects
Revises: 0006_endpoint_monitors
Create Date: 2026-06-12

"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0007_monitor_projects"
down_revision = "0006_endpoint_monitors"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "monitor_projects",
        sa.Column("id", sa.Integer, primary_key=True, index=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("description", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()")),
    )

    op.add_column(
        "endpoint_monitors",
        sa.Column(
            "project_id",
            sa.Integer,
            sa.ForeignKey("monitor_projects.id", ondelete="SET NULL"),
            nullable=True,
            index=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("endpoint_monitors", "project_id")
    op.drop_table("monitor_projects")
