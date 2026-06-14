import pytest
from jose import JWTError

from app.core.action_tokens import create_action_token, decode_action_token


def _sample_action() -> dict:
    return {
        "type": "k8s_scale_deployment",
        "namespace": "prod",
        "params": {"deployment_name": "api", "replicas": 3},
    }


def test_action_token_roundtrip():
    token = create_action_token(7, _sample_action())
    payload = decode_action_token(token)
    assert payload["sub"] == "7"
    assert payload["typ"] == "action"
    assert payload["act"]["params"]["replicas"] == 3


def test_decode_rejects_tampered_action_token():
    token = create_action_token(7, _sample_action())
    with pytest.raises(JWTError):
        decode_action_token(token + "tamper")


def test_decode_rejects_non_action_token():
    # A normal access token isn't an action token, even though it's validly signed.
    from app.core.security import create_access_token

    access = create_access_token(7, "admin")
    with pytest.raises(JWTError):
        decode_action_token(access)
