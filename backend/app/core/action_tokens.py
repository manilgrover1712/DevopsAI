from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict

from jose import JWTError, jwt

from app.config import get_settings

settings = get_settings()


ACTION_TOKEN_TTL_MINUTES = 10


def create_action_token(user_id: int, action: Dict[str, Any]) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACTION_TOKEN_TTL_MINUTES)
    payload = {
        "typ": "action",
        "sub": str(user_id),
        "act": action,
        "exp": expire,
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_action_token(token: str) -> Dict[str, Any]:
    payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    if payload.get("typ") != "action":
        raise JWTError("Invalid action token type")
    return payload

