"""Password hashing and signed session cookie utilities for TomatoVision."""

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Optional

# Secret key loaded from environment; falls back to random runtime secret if unset
_DEFAULT_RUNTIME_SECRET = secrets.token_hex(32)
PBKDF2_ITERATIONS = 200_000
SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7  # 7 days


def _get_secret_bytes() -> bytes:
    """Return signing key bytes without hardcoding secrets into Git."""
    raw = os.environ.get("TOMATOVISION_SECRET_KEY", _DEFAULT_RUNTIME_SECRET)
    return raw.encode("utf-8")


def hash_password(plain_password: str) -> str:
    """Hash a user password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        plain_password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    )
    return f"{salt}${dk.hex()}"


def verify_password(plain_password: str, stored_hash: str) -> bool:
    """Check a plain password against its salted PBKDF2 hash in constant time."""
    if "$" not in stored_hash:
        return False
    salt, expected_hex = stored_hash.split("$", 1)
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        plain_password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    )
    return hmac.compare_digest(dk.hex(), expected_hex)


def create_session_token(user_id: int, email: str) -> str:
    """Create a tamper-proof HMAC-signed session token for browser cookies."""
    payload = {
        "uid": int(user_id),
        "email": email,
        "exp": int(time.time()) + SESSION_MAX_AGE_SECONDS,
    }
    raw_json = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    b64_payload = base64.urlsafe_b64encode(raw_json).decode("ascii")
    sig = hmac.new(_get_secret_bytes(), b64_payload.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64_payload}.{sig}"


def verify_session_token(token: Optional[str]) -> Optional[int]:
    """Validate token signature and expiry, returning user_id if valid."""
    if not token or "." not in token:
        return None
    b64_payload, provided_sig = token.rsplit(".", 1)
    expected_sig = hmac.new(
        _get_secret_bytes(),
        b64_payload.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(provided_sig, expected_sig):
        return None

    try:
        raw_json = base64.urlsafe_b64decode(b64_payload.encode("ascii"))
        data = json.loads(raw_json.decode("utf-8"))
        if int(data.get("exp", 0)) < int(time.time()):
            return None
        return int(data["uid"])
    except Exception:
        return None
