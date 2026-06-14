"""Add endpoint_monitors and endpoint_check_results tables

Revision ID: 0006_endpoint_monitors
Revises: 0005_add_user_permissions
Create Date: 2026-06-12

"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0006_endpoint_monitors"
down_revision = "0005_add_user_permissions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Create MonitorStatus enum
    monitor_status = sa.Enum("up", "down", "degraded", "unknown", name="monitorstatus")
    monitor_status.create(op.get_bind(), checkfirst=True)

    op.create_table(
        "endpoint_monitors",
        sa.Column("id", sa.Integer, primary_key=True, index=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("url", sa.String(2048), nullable=False),
        sa.Column("check_interval_seconds", sa.Integer, nullable=False, server_default="300"),
        sa.Column("enabled", sa.Boolean, nullable=False, server_default="true"),
        sa.Column("last_checked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "last_status",
            sa.Enum("up", "down", "degraded", "unknown", name="monitorstatus"),
            nullable=False,
            server_default="unknown",
        ),
        sa.Column("last_response_time_ms", sa.Integer, nullable=True),
        sa.Column("last_cert_expiry_days", sa.Integer, nullable=True),
        sa.Column("last_error", sa.Text, nullable=True),
        sa.Column("open_incident_id", sa.Integer, sa.ForeignKey("incidents.id"), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            onupdate=sa.text("now()"),
        ),
    )

    op.create_table(
        "endpoint_check_results",
        sa.Column("id", sa.Integer, primary_key=True, index=True),
        sa.Column(
            "monitor_id",
            sa.Integer,
            sa.ForeignKey("endpoint_monitors.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "checked_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
        ),
        sa.Column("is_up", sa.Boolean, nullable=False),
        sa.Column("status_code", sa.Integer, nullable=True),
        sa.Column("response_time_ms", sa.Integer, nullable=True),
        sa.Column("cert_expiry_days", sa.Integer, nullable=True),
        sa.Column("error", sa.Text, nullable=True),
    )


def downgrade() -> None:
    op.drop_table("endpoint_check_results")
    op.drop_table("endpoint_monitors")
    sa.Enum(name="monitorstatus").drop(op.get_bind(), checkfirst=True)
