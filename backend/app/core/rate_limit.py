"""Shared slowapi limiter, keyed by client IP.

Imported by main.py (to register the limiter + 429 handler) and by routes that
apply per-endpoint limits via the @limiter.limit(...) decorator.
"""

from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
