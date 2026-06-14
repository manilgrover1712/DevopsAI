from datetime import datetime, timedelta, timezone

from jose import jwt

from app.config import get_settings
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)

settings = get_settings()


def test_password_hash_roundtrip():
    hashed = hash_password("s3cret-pass")
    assert hashed != "s3cret-pass"
    assert verify_password("s3cret-pass", hashed)
    assert not verify_password("wrong", hashed)


def test_access_token_roundtrip():
    token = create_access_token(42, "admin")
    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == "42"
    assert payload["role"] == "admin"


def test_decode_rejects_tampered_token():
    token = create_access_token(1, "viewer")
    assert decode_access_token(token + "x") is None


def test_decode_rejects_wrong_secret():
    forged = jwt.encode({"sub": "1"}, "not-the-secret", algorithm=settings.jwt_algorithm)
    assert decode_access_token(forged) is None


def test_decode_rejects_expired_token():
    expired = jwt.encode(
        {"sub": "1", "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    assert decode_access_token(expired) is None
