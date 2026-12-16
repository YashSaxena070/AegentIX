"""Passwords, login tokens, API keys and encryption of stored secrets."""

import base64
import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from cryptography.fernet import Fernet

from app.config import settings

# --- Passwords ---------------------------------------------------------------


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def check_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


# --- Login tokens (JWT) ------------------------------------------------------


def create_token(user_id: str) -> str:
    expires = datetime.now(timezone.utc) + timedelta(hours=settings.TOKEN_EXPIRE_HOURS)
    return jwt.encode({"sub": user_id, "exp": expires}, settings.SECRET_KEY, algorithm="HS256")


def read_token(token: str) -> str | None:
    """Returns the user id, or None if the token is invalid or expired."""
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])["sub"]
    except jwt.PyJWTError:
        return None


# --- API keys ----------------------------------------------------------------

API_KEY_PREFIX = "agx_"


def new_api_key() -> str:
    return API_KEY_PREFIX + secrets.token_urlsafe(32)


def hash_api_key(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


# --- Encrypting agent credentials --------------------------------------------

_fernet = Fernet(base64.urlsafe_b64encode(hashlib.sha256(settings.SECRET_KEY.encode()).digest()))


def encrypt_json(data: dict) -> str:
    if not data:
        return ""
    return _fernet.encrypt(json.dumps(data).encode()).decode()


def decrypt_json(token: str) -> dict:
    if not token:
        return {}
    return json.loads(_fernet.decrypt(token.encode()))
