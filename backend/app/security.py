"""Passwords, login tokens, API keys and encryption of stored secrets."""

import base64
import hashlib
import json
import secrets

import bcrypt
from cryptography.fernet import Fernet

from app.config import settings

# --- Passwords ---------------------------------------------------------------


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def check_password(password: str, password_hash: str) -> bool:
    return len(password.encode()) <= 72 and bcrypt.checkpw(password.encode(), password_hash.encode())


# --- Opaque, individually revocable login tokens ------------------------------


def create_token() -> str:
    return 'session_' + secrets.token_urlsafe(32)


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
