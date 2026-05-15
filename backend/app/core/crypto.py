from cryptography.fernet import Fernet, InvalidToken
from app.config import get_settings

settings = get_settings()


def _get_fernet() -> Fernet:
    key = (settings.credential_encryption_key or "").strip()
    if not key:
        raise ValueError("CREDENTIAL_ENCRYPTION_KEY is not configured")
    return Fernet(key.encode("utf-8"))


def encrypt_secret(value: str) -> str:
    if value is None or value == "":
        return value
    f = _get_fernet()
    return f.encrypt(value.encode("utf-8")).decode("utf-8")


def decrypt_secret(value: str) -> str:
    if value is None or value == "":
        return value
    f = _get_fernet()
    try:
        return f.decrypt(value.encode("utf-8")).decode("utf-8")
    except InvalidToken as e:
        raise ValueError("Encrypted credential cannot be decrypted (wrong key?)") from e

