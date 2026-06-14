import pytest

from app.core.crypto import decrypt_secret, encrypt_secret


def test_encrypt_decrypt_roundtrip():
    plaintext = "AKIAEXAMPLESECRET/value+with=chars"
    encrypted = encrypt_secret(plaintext)
    assert encrypted != plaintext
    assert decrypt_secret(encrypted) == plaintext


def test_empty_values_pass_through():
    assert encrypt_secret("") == ""
    assert decrypt_secret("") == ""


def test_decrypt_rejects_garbage():
    with pytest.raises(ValueError):
        decrypt_secret("not-a-valid-fernet-token")
