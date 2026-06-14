"""Normalize user.role to varchar (admin | viewer)

Revision ID: 0004_user_role_varchar
Revises: 0003_cost_reports_aws_profile
Create Date: 2026-05-18

"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0004_user_role_varchar"
down_revision = "0003_cost_reports_aws_profile"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    row = bind.execute(
        sa.text(
            """
            SELECT data_type, udt_name FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'role'
            """
        )
    ).fetchone()
    if not row:
        return
    data_type, udt_name = row[0], row[1]

    if data_type == "USER-DEFINED" and udt_name:
        op.execute(
            sa.text(
                "UPDATE users SET role = CAST('viewer' AS text) WHERE CAST(role AS text) NOT IN ('admin', 'viewer')"
            )
        )
        op.execute(
            sa.text("ALTER TABLE users ALTER COLUMN role TYPE varchar(16) USING CAST(role AS text)")
        )
        op.execute(sa.text("ALTER TABLE users ALTER COLUMN role SET DEFAULT 'viewer'"))
        try:
            op.execute(sa.text(f'DROP TYPE IF EXISTS "{udt_name}"'))
        except Exception:
            pass
    else:
        op.execute(
            sa.text(
                "UPDATE users SET role = 'viewer' WHERE lower(trim(role)) NOT IN ('admin', 'viewer')"
            )
        )


def downgrade() -> None:
    pass
