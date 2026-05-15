"""
Simple API smoke test for local dev.

Requires the stack running:
  docker compose up --build
"""

from __future__ import annotations

import os
import sys
import time
import json
from typing import Any, Tuple, Dict, Optional

from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError


API_URL = os.environ.get("API_URL", "http://localhost:8000")


def _fail(msg: str) -> None:
    print(f"[FAIL] {msg}")
    sys.exit(1)


def _ok(msg: str) -> None:
    print(f"[OK] {msg}")


def _req(
    method: str,
    path: str,
    *,
    headers: Optional[Dict[str, str]] = None,
    json_body: Any = None,
) -> Tuple[int, bytes]:
    url = f"{API_URL}{path}"
    data = None
    hdrs: Dict[str, str] = dict(headers or {})
    if json_body is not None:
        data = json.dumps(json_body).encode("utf-8")
        hdrs["Content-Type"] = "application/json"

    req = Request(url, data=data, method=method, headers=hdrs)
    try:
        with urlopen(req, timeout=10) as resp:
            body = resp.read()
            return resp.status, body
    except HTTPError as e:
        return e.code, e.read()
    except URLError as e:
        raise e


def _json(status: int, body: bytes) -> Any:
    if not body:
        return None
    try:
        return json.loads(body.decode("utf-8"))
    except Exception:
        return body[:200].decode("utf-8", errors="replace")


def main() -> None:
    start = time.time()
    for _ in range(30):
        try:
            status, _ = _req("GET", "/api/health")
            if status == 200:
                break
        except Exception:
            time.sleep(1)
    else:
        _fail("Backend not reachable on /api/health")

    status, body = _req("GET", "/api/health")
    if status != 200:
        _fail(f"Health check failed: {status}")
    health = _json(status, body) or {}
    _ok(f"Health: {health.get('status')} (db={health.get('checks', {}).get('db', {}).get('ok')})")

    # Register/login cycle (unique user per run)
    ts = int(time.time())
    email = f"smoke_{ts}@example.com"
    username = f"smoke_{ts}"
    password = "smoke-password"

    status, body = _req(
        "POST",
        "/api/auth/register",
        json_body={"email": email, "username": username, "password": password},
    )
    if status not in (200, 201):
        _fail(f"Register failed: {status} {_json(status, body)}")
    _ok("Register")

    status, body = _req("POST", "/api/auth/login", json_body={"email": email, "password": password})
    if status != 200:
        _fail(f"Login failed: {status} {_json(status, body)}")
    token = (_json(status, body) or {}).get("access_token")
    if not token:
        _fail("Login response missing access_token")
    _ok("Login")

    headers = {"Authorization": f"Bearer {token}"}

    status, body = _req("GET", "/api/auth/me", headers=headers)
    if status != 200:
        _fail(f"/me failed: {status} {_json(status, body)}")
    _ok("/me")

    # Basic list endpoints (should be 200, even if empty)
    for path in ("/api/dashboard/summary", "/api/logs", "/api/incidents", "/api/aws/profiles", "/api/k8s/clusters"):
        status, body = _req("GET", path, headers=headers)
        if status != 200:
            _fail(f"{path} failed: {status} {_json(status, body)}")
        _ok(path)

    elapsed = time.time() - start
    _ok(f"Smoke passed in {elapsed:.1f}s")


if __name__ == "__main__":
    main()
