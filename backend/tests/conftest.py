"""Shared test setup.

These are fast unit tests with no external services. We pin a deterministic
JWT secret and a valid Fernet key via the environment before app modules load,
so token signing and credential encryption work in isolation.
"""

import os

from cryptography.fernet import Fernet

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("CREDENTIAL_ENCRYPTION_KEY", Fernet.generate_key().decode())
