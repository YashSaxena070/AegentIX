"""Account and session management. API keys never authorize interactive security changes."""
import base64
import io
from datetime import datetime
from uuid import UUID

import httpx
import pyotp
import qrcode
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import accounts, limits, operations
from app.audit import AuditOut, audit
from app.config import settings
from app.db import SessionLocal, get_db
from app.deps import browser_user, current_user
from app.models import AccountSecurity, ApiKey, AuditEvent, AuthChallenge, LoginSession, User, now
from app.schemas import ApiKeyIn, ApiKeyOut, LoginIn, NewApiKeyOut, Out, SignupIn, TokenOut, UserOut
from app.security import check_password, encrypt_json, hash_api_key, hash_password, new_api_key

router = APIRouter(tags=['Account'])
UNKNOWN_USER_HASH = hash_password('not-a-real-password')


class Proof(BaseModel):
    password: str = Field(max_length=200)
    code: str = Field(default='', max_length=64)


class Enrollment(BaseModel):
    challenge: str = Field(min_length=20, max_length=128)
    code: str = Field(pattern=r'^[0-9]{6}$')


class Forgot(BaseModel):
    email: EmailStr


class Reset(Forgot):
    password: str = Field(min_length=8, max_length=200)
    token: str = Field(default='', max_length=128)
    code: str = Field(default='', max_length=64)

    @field_validator('password')
    @classmethod
    def password_limit(cls, value):
        return SignupIn.bcrypt_length(value)


class SessionOut(Out):
    id: str
    method: str
    created_at: datetime
    expires_at: datetime
    current: bool = False


@router.get('/auth/options')
def options():
    available = {'sso': settings.sso_enabled, 'email_recovery': settings.recovery_mail_enabled}
    if settings.sso_enabled and settings.OIDC_ISSUER == 'https://accounts.google.com':
        available['sso_provider'] = 'google'
    if settings.recovery_mail_enabled and settings.test_mail_sender:
        available['email_recovery_limited'] = True
    return available


@router.post('/auth/signup', response_model=TokenOut, status_code=201)
def signup(body: SignupIn, request: Request, db: Session = Depends(get_db)):
    limits.take(f'signup:{limits.client_ip(request)}', limits.SIGNUPS_PER_IP, 'Too many new accounts from your network.')
    email = body.email.lower()
    if db.query(User).filter_by(email=email).first():
        raise HTTPException(409, 'An account with this email already exists')
    user = User(name=body.name, email=email, password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, 'An account with this email already exists') from exc
    return accounts.issue_session(db, user, 'signup')


@router.post('/auth/login', response_model=TokenOut)
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    email = body.email.lower()
    limits.take(f'login:{limits.client_ip(request)}', limits.LOGINS_PER_IP, 'Too many sign-in attempts.')
    email_key = 'login-failed:' + email
    limits.take(email_key, limits.FAILED_LOGINS_PER_EMAIL, 'Too many wrong passwords or codes for this account.')
    user = db.query(User).filter_by(email=email).with_for_update().first()
    password_ok = check_password(body.password, user.password_hash if user else UNKNOWN_USER_HASH)
    if not user or not password_ok:
        raise HTTPException(401, 'Wrong email or password')
    security = accounts.security_for(db, user)
    accounts.require_factor(db, security, body.code)
    limits.forget(db, email_key)
    return accounts.issue_session(db, user, 'password_mfa' if security.totp_encrypted else 'password')


@router.get('/auth/me', response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.get('/auth/security')
def status(user: User = Depends(browser_user), db: Session = Depends(get_db)):
    security = db.get(AccountSecurity, user.id)
    return {**options(), 'mfa': bool(security and security.totp_encrypted),
            'sso_linked': bool(security and security.subject),
            'codes_left': len(security.recovery_hashes) if security else 0}


@router.get('/auth/audit', response_model=list[AuditOut])
def account_audit(user: User = Depends(browser_user), db: Session = Depends(get_db)):
    return db.query(AuditEvent).filter_by(actor_id=user.id).order_by(AuditEvent.created_at.desc()).limit(100).all()


@router.get('/auth/sessions', response_model=list[SessionOut])
def sessions(request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    rows = db.query(LoginSession).filter_by(user_id=user.id).filter(LoginSession.expires_at > now()).order_by(
        LoginSession.created_at.desc())
    return [SessionOut.model_validate(row).model_copy(update={'current': row.id == request.state.session_id}) for row in rows]


@router.post('/auth/logout', status_code=204)
def logout(request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    db.query(LoginSession).filter_by(user_id=user.id, id=request.state.session_id).delete()
    audit(db, user.id, 'session.logout', request.state.session_id)
    db.commit()


@router.delete('/auth/sessions/{session_id}', status_code=204)
def revoke_session(session_id: UUID, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    if not db.query(LoginSession).filter_by(user_id=user.id, id=str(session_id)).delete():
        raise HTTPException(404, 'Session not found.')
    audit(db, user.id, 'session.revoked', str(session_id))
    db.commit()


@router.delete('/auth/sessions', status_code=204)
def revoke_all(request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    accounts.lock_user(db, user.id, request)
    accounts.revoke_others(db, user.id)
    audit(db, user.id, 'session.revoked_all')
    db.commit()


@router.post('/auth/mfa/setup')
def setup(body: Proof, request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    security = accounts.reauthenticate(db, user, request, body.password)
    if security.totp_encrypted:
        raise HTTPException(409, 'An authenticator is already connected.')
    db.query(AuthChallenge).filter_by(user_id=user.id, purpose='enroll').delete()
    secret = pyotp.random_base32()
    token = accounts.challenge(db, 'enroll', user.id, {'secret': secret, 'session': request.state.session_id})
    uri = pyotp.TOTP(secret).provisioning_uri(user.email, issuer_name='Aegentix')
    png = io.BytesIO()
    qrcode.make(uri).save(png, format='PNG')
    db.commit()
    return {'challenge': token, 'secret': secret, 'qr': 'data:image/png;base64,' + base64.b64encode(png.getvalue()).decode()}


@router.post('/auth/mfa/confirm')
def confirm(body: Enrollment, request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    limits.take('enroll:' + user.id, (8, 600), 'Too many verification attempts.')
    accounts.lock_user(db, user.id, request)
    security = accounts.security_for(db, user)
    _, payload = accounts.take_challenge(db, 'enroll', body.challenge, user.id)
    if payload['session'] != request.state.session_id or security.totp_encrypted:
        raise HTTPException(400, 'Start setup again from this session.')
    step = accounts.totp_step(payload['secret'], body.code, -1)
    if step is None:
        raise HTTPException(400, 'Check the code and your device clock.')
    security.totp_encrypted = encrypt_json({'secret': payload['secret']})
    security.last_step = step
    codes = accounts.new_codes(security)
    accounts.revoke_others(db, user.id, request.state.session_id)
    audit(db, user.id, 'mfa.enabled')
    db.commit()
    return {'codes': codes}


@router.post('/auth/mfa/disable', status_code=204)
def disable(body: Proof, request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    security = accounts.reauthenticate(db, user, request, body.password, body.code)
    security.totp_encrypted = ''
    security.last_step = -1
    security.recovery_hashes = []
    accounts.revoke_others(db, user.id, request.state.session_id)
    audit(db, user.id, 'mfa.disabled')
    db.commit()


@router.post('/auth/recovery/codes')
def renew_codes(body: Proof, request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    security = accounts.reauthenticate(db, user, request, body.password, body.code)
    codes = accounts.new_codes(security)
    audit(db, user.id, 'recovery.codes_replaced')
    db.commit()
    return {'codes': codes}


async def send_reset(email: str, link: str) -> None:
    async with httpx.AsyncClient(timeout=10, follow_redirects=False) as client:
        await operations.send_email(client, email, 'Reset your Aegentix password',
            f'Open this link within 15 minutes to reset your password.\n{link}\nIgnore this email if you did not request it.')


async def prepare_reset(email: str) -> None:
    if not settings.recovery_mail_enabled:
        return
    # The Resend test sender is only usable by the provider account owner. Avoid sending
    # customer data to a test integration or generating a link that cannot be delivered.
    if settings.test_mail_sender and email != settings.OPS_ALERT_EMAIL.lower():
        return
    with SessionLocal.begin() as db:
        user = db.query(User).filter_by(email=email).with_for_update().first()
        if not user:
            return
        db.query(AuthChallenge).filter_by(user_id=user.id, purpose='reset').delete()
        token = accounts.challenge(db, 'reset', user.id, {}, minutes=15)
        audit(db, user.id, 'recovery.link_requested')
    try:
        await send_reset(email, settings.APP_URL.rstrip('/') + '/login#reset=' + token)
    except httpx.HTTPError as exc:
        operations.report_exception('recovery.delivery', exc)


@router.post('/auth/recovery/request', status_code=202)
def request_recovery(body: Forgot, request: Request, tasks: BackgroundTasks):
    email = body.email.lower()
    limits.take('forgot:' + limits.client_ip(request), (10, 900), 'Too many recovery requests.')
    limits.take('forgot-email:' + email, (3, 900), 'Too many recovery requests.')
    tasks.add_task(prepare_reset, email)
    return {'message': 'If email recovery is available for this account, a link will arrive shortly.'}


@router.post('/auth/recovery/reset', status_code=204)
def reset(body: Reset, request: Request, db: Session = Depends(get_db)):
    email = body.email.lower()
    limits.take('reset:' + limits.client_ip(request), (10, 900), 'Too many recovery attempts.')
    limits.take('reset-email:' + email, (5, 900), 'Too many recovery attempts.')
    user = db.query(User).filter_by(email=email).with_for_update().first()
    error = HTTPException(400, 'Invalid or expired recovery details.')
    if not user:
        raise error
    security = accounts.security_for(db, user)
    if body.token:
        try:
            accounts.take_challenge(db, 'reset', body.token, user.id)
            accounts.require_factor(db, security, body.code)
        except HTTPException:
            raise error from None
    elif accounts.recovery_digest(body.code) in security.recovery_hashes:
        # Emergency recovery is also for loss of the authenticator.
        security.totp_encrypted = ''
        security.last_step = -1
    else:
        raise error
    user.password_hash = hash_password(body.password)
    security.recovery_hashes = []
    security.issuer = security.subject = None
    accounts.revoke_others(db, user.id)
    db.query(ApiKey).filter_by(user_id=user.id).delete()
    limits.forget(db, 'login-failed:' + email)
    audit(db, user.id, 'recovery.password_reset')
    db.commit()


@router.get('/api-keys', response_model=list[ApiKeyOut])
def list_keys(user: User = Depends(browser_user), db: Session = Depends(get_db)):
    return db.query(ApiKey).filter_by(user_id=user.id).order_by(ApiKey.created_at.desc()).all()


@router.post('/api-keys', response_model=NewApiKeyOut, status_code=201)
def create_key(body: ApiKeyIn, request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    accounts.lock_user(db, user.id, request)
    key = new_api_key()
    row = ApiKey(user_id=user.id, name=body.name, prefix=key[:10], key_hash=hash_api_key(key))
    db.add(row)
    db.flush()
    audit(db, user.id, 'api_key.created', row.id)
    db.commit()
    return NewApiKeyOut(**ApiKeyOut.model_validate(row).model_dump(), key=key)


@router.delete('/api-keys/{key_id}', status_code=204)
def delete_key(key_id: str, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    row = db.get(ApiKey, key_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, 'API key not found')
    db.delete(row)
    audit(db, user.id, 'api_key.revoked', row.id)
    db.commit()
