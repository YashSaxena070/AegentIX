"""Interactive sign-in, factor checks and short-lived one-use challenges."""
import secrets
from datetime import timedelta

import pyotp
from fastapi import HTTPException, Request
from sqlalchemy.orm import Session

from app import limits
from app.audit import audit
from app.config import settings
from app.models import AccountSecurity, AuthChallenge, LoginSession, User, now
from app.schemas import TokenOut, UserOut
from app.security import check_password, create_token, decrypt_json, encrypt_json, hash_api_key


def lock_user(db: Session, user_id: str, request: Request | None = None) -> User:
    user = db.query(User).filter_by(id=user_id).with_for_update().populate_existing().one_or_none()
    if not user:
        raise HTTPException(401, 'Sign in again.')
    if request is not None:
        active = db.query(LoginSession).filter_by(user_id=user.id, id=request.state.session_id).filter(
            LoginSession.expires_at > now()).first()
        if not active:
            raise HTTPException(401, 'Sign in again.')
    return user


def security_for(db: Session, user: User) -> AccountSecurity:
    # The caller holds the user row lock, including when creating the first security record.
    security = db.get(AccountSecurity, user.id)
    if security is None:
        security = AccountSecurity(user_id=user.id)
        db.add(security)
        db.flush()
    return security


def issue_session(db: Session, user: User, method: str) -> TokenOut:
    token = create_token()
    row = LoginSession(user_id=user.id, token_hash=hash_api_key(token), method=method,
                       expires_at=now() + timedelta(hours=settings.TOKEN_EXPIRE_HOURS))
    db.add(row)
    db.flush()
    audit(db, user.id, 'session.' + method, row.id)
    db.commit()
    return TokenOut(token=token, user=UserOut.model_validate(user))


def revoke_others(db: Session, user_id: str, keep: str | None = None) -> None:
    sessions = db.query(LoginSession).filter_by(user_id=user_id)
    if keep:
        sessions = sessions.filter(LoginSession.id != keep)
    sessions.delete(synchronize_session=False)
    db.query(AuthChallenge).filter_by(user_id=user_id).delete(synchronize_session=False)


def challenge(db: Session, purpose: str, user_id: str | None, payload: dict, minutes: int = 10) -> str:
    token = secrets.token_urlsafe(32)
    db.add(AuthChallenge(digest=hash_api_key(token), purpose=purpose, user_id=user_id,
                         payload=encrypt_json(payload), expires_at=now() + timedelta(minutes=minutes)))
    return token


def take_challenge(db: Session, purpose: str, token: str, user_id: str | None = None) -> tuple[str | None, dict]:
    query = db.query(AuthChallenge).filter_by(digest=hash_api_key(token), purpose=purpose).filter(
        AuthChallenge.expires_at > now())
    if user_id:
        query = query.filter_by(user_id=user_id)
    row = query.with_for_update().first()
    if not row or query.delete(synchronize_session=False) != 1:
        raise HTTPException(400, 'This request has expired or was already used. Start again.')
    return row.user_id, decrypt_json(row.payload)


def recovery_digest(code: str) -> str:
    return hash_api_key('recovery/' + code.strip().lower().replace('-', ''))


def new_codes(security: AccountSecurity) -> list[str]:
    codes = ['-'.join(secrets.token_hex(4) for _ in range(4)) for _ in range(8)]
    security.recovery_hashes = [recovery_digest(code) for code in codes]
    return codes


def totp_step(secret: str, code: str, last_step: int) -> int | None:
    if len(code) != 6 or not code.isascii() or not code.isdigit():
        return None
    totp = pyotp.TOTP(secret)
    current = totp.timecode(now())
    for step in (current, current - 1, current + 1):
        if step > last_step and secrets.compare_digest(totp.generate_otp(step), code):
            return step
    return None


def require_factor(db: Session, security: AccountSecurity, code: str) -> None:
    if not security.totp_encrypted:
        return
    if not code:
        raise HTTPException(403, 'Enter an authenticator code or recovery code.')
    step = totp_step(decrypt_json(security.totp_encrypted)['secret'], code.strip(), security.last_step)
    if step is not None:
        security.last_step = step
        return
    digest = recovery_digest(code)
    if digest in security.recovery_hashes:
        security.recovery_hashes = [old for old in security.recovery_hashes if old != digest]
        audit(db, security.user_id, 'recovery.code_used')
        return
    raise HTTPException(400, 'Invalid or already used code. Try a new code.')


def reauthenticate(db: Session, user: User, request: Request, password: str, code: str = '') -> AccountSecurity:
    key = 'reauth:' + user.id
    limits.take(key, (6, 900), 'Too many attempts. Try again later.')
    user = lock_user(db, user.id, request)
    if not check_password(password, user.password_hash):
        raise HTTPException(400, 'Check your current password.')
    security = security_for(db, user)
    require_factor(db, security, code)
    limits.forget(db, key)
    return security
