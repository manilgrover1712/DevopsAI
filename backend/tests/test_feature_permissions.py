"""Unit tests for the require_feature dependency (no services needed)."""

from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException  # noqa: F401 — used via pytest.raises

from app.core.deps import require_feature
from app.models.user import UserRole


def _make_user(role: UserRole, permissions):
    """Create a lightweight mock User — avoids SQLAlchemy instrumentation."""
    u = MagicMock()
    u.role = role
    u.permissions = permissions
    return u


# ──────────────────────────────────────────────────────────────────────────────
# Admin always passes
# ──────────────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_admin_bypasses_feature_check():
    admin = _make_user(UserRole.ADMIN, [])
    checker = require_feature("logs")
    result = await checker(current_user=admin)
    assert result is admin


# ──────────────────────────────────────────────────────────────────────────────
# Viewer with the right permission passes
# ──────────────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_viewer_with_feature_passes():
    viewer = _make_user(UserRole.VIEWER, ["logs", "chat"])
    checker = require_feature("logs")
    result = await checker(current_user=viewer)
    assert result is viewer


# ──────────────────────────────────────────────────────────────────────────────
# Viewer without the permission gets 403
# ──────────────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_viewer_without_feature_raises_403():
    viewer = _make_user(UserRole.VIEWER, ["chat"])
    checker = require_feature("kubernetes")
    with pytest.raises(HTTPException) as exc_info:
        await checker(current_user=viewer)
    assert exc_info.value.status_code == 403
    assert "kubernetes" in exc_info.value.detail


@pytest.mark.asyncio
async def test_viewer_with_empty_permissions_raises_403():
    viewer = _make_user(UserRole.VIEWER, [])
    checker = require_feature("logs")
    with pytest.raises(HTTPException) as exc_info:
        await checker(current_user=viewer)
    assert exc_info.value.status_code == 403


@pytest.mark.asyncio
async def test_viewer_with_null_permissions_raises_403():
    viewer = _make_user(UserRole.VIEWER, None)
    checker = require_feature("incidents")
    with pytest.raises(HTTPException) as exc_info:
        await checker(current_user=viewer)
    assert exc_info.value.status_code == 403


# ──────────────────────────────────────────────────────────────────────────────
# All six feature keys work
# ──────────────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
@pytest.mark.parametrize("feature", ["chat", "logs", "incidents", "kubernetes", "aws", "cost"])
async def test_all_features_grantable(feature: str):
    viewer = _make_user(UserRole.VIEWER, [feature])
    checker = require_feature(feature)
    result = await checker(current_user=viewer)
    assert result is viewer
