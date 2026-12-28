"""OIDC authorization code flow with PKCE and explicit, authenticated account linking."""
import base64
import hashlib
import secrets
from urllib.parse import urlencode, urlsplit

import httpx
import jwt
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import accounts, limits
from app.audit import audit
from app.config import settings
from app.db import get_db
from app.deps import browser_user
from app.models import AccountSecurity, AuthChallenge, User
from app.routes.auth import Proof
from app.schemas import TokenOut

router = APIRouter(prefix='/auth/sso', tags=['Single sign-on'])


class Callback(BaseModel):
    state: str = Field(min_length=20, max_length=128)
    code: str = Field(min_length=1, max_length=4096)


class Factor(BaseModel):
    challenge: str = Field(min_length=20, max_length=128)
    code: str = Field(min_length=1, max_length=64)


def redirect_uri() -> str:
    return settings.APP_URL.rstrip('/') + '/login'


def configured() -> None:
    if not settings.sso_enabled:
        raise HTTPException(503, 'Single sign-on is not configured.')


def endpoint(url: str) -> str:
    parts = urlsplit(url)
    if parts.scheme != 'https' or not parts.hostname or parts.username or parts.fragment:
        raise ValueError('Invalid provider endpoint')
    return url


async def discovery() -> dict:
    configured()
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            response = await client.get(endpoint(settings.OIDC_ISSUER.rstrip('/') + '/.well-known/openid-configuration'))
            info = response.raise_for_status().json()
        if info['issuer'] != settings.OIDC_ISSUER:
            raise ValueError('Unexpected issuer')
        return {k: endpoint(info[k]) for k in ('authorization_endpoint', 'token_endpoint', 'jwks_uri')}
    except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError) as exc:
        raise HTTPException(503, 'Single sign-on is temporarily unavailable.') from exc


def begin(db: Session, info: dict, user_id: str | None = None, session_id: str | None = None):
    verifier, nonce = secrets.token_urlsafe(48), secrets.token_urlsafe(32)
    pkce = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    state = accounts.challenge(db, 'oidc-link' if user_id else 'oidc-login', user_id,
                               {'verifier': verifier, 'nonce': nonce, 'session': session_id,
                                'issuer': settings.OIDC_ISSUER, 'client': settings.OIDC_CLIENT_ID})
    db.commit()
    params = urlencode({'response_type': 'code', 'client_id': settings.OIDC_CLIENT_ID, 'redirect_uri': redirect_uri(),
                        'scope': 'openid email', 'state': state, 'nonce': nonce, 'code_challenge': pkce,
                        'code_challenge_method': 'S256', 'prompt': 'select_account'})
    url = info['authorization_endpoint']
    return {'state': state, 'url': url + ('&' if '?' in url else '?') + params}


def verify_id_token(token: str, keys: dict, nonce: str) -> dict:
    header = jwt.get_unverified_header(token)
    key = next((k for k in jwt.PyJWKSet.from_dict(keys).keys if k.key_id and k.key_id == header.get('kid')
                and k.public_key_use in ('sig', None) and k.algorithm_name == 'RS256'), None)
    if not key:
        raise ValueError('Unknown signing key')
    issuers = [settings.OIDC_ISSUER]
    if settings.OIDC_ISSUER == 'https://accounts.google.com':
        issuers.append('accounts.google.com')  # Google documents both forms for the same issuer.
    claims = jwt.decode(token, key.key, algorithms=['RS256'], issuer=issuers,
                        audience=settings.OIDC_CLIENT_ID, leeway=30,
                        options={'require': ['exp', 'iat', 'iss', 'aud', 'sub', 'nonce']})
    if claims['nonce'] != nonce or not isinstance(claims['sub'], str) or not 0 < len(claims['sub']) <= 255:
        raise ValueError('Missing identity')
    if ('azp' in claims or (isinstance(claims['aud'], list) and len(claims['aud']) > 1)) and (
            claims.get('azp') != settings.OIDC_CLIENT_ID):
        raise ValueError('Unexpected party')
    claims['iss'] = settings.OIDC_ISSUER
    return claims


async def exchange(body: Callback, data: dict) -> dict:
    info = await discovery()
    if data['issuer'] != settings.OIDC_ISSUER or data['client'] != settings.OIDC_CLIENT_ID:
        raise HTTPException(400, 'Single sign-on settings changed. Start again.')
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(info['token_endpoint'], auth=(settings.OIDC_CLIENT_ID, settings.OIDC_CLIENT_SECRET),
                data={'grant_type': 'authorization_code', 'code': body.code, 'redirect_uri': redirect_uri(),
                      'code_verifier': data['verifier']})
            token = response.raise_for_status().json()['id_token']
            keys = (await client.get(info['jwks_uri'])).raise_for_status().json()
        return verify_id_token(token, keys, data['nonce'])
    except (httpx.HTTPError, jwt.PyJWTError, KeyError, TypeError, ValueError, AttributeError) as exc:
        raise HTTPException(400, 'Could not verify this sign-in. Start again.') from exc


@router.post('/start')
async def start(request: Request, db: Session = Depends(get_db)):
    configured()
    limits.take('sso:' + limits.client_ip(request), (20, 900), 'Too many sign-in attempts.')
    return begin(db, await discovery())


@router.post('/link')
async def link(body: Proof, request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    db.commit()
    info = await discovery()
    security = accounts.reauthenticate(db, user, request, body.password, body.code)
    if security.subject:
        raise HTTPException(409, 'Unlink the current identity first.')
    return begin(db, info, user.id, request.state.session_id)


@router.post('/link/finish', status_code=204)
async def finish_link(body: Callback, request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    _, payload = accounts.take_challenge(db, 'oidc-link', body.state, user.id)
    if payload['session'] != request.state.session_id:
        raise HTTPException(400, 'Finish linking in the same session.')
    db.commit()
    claims = await exchange(body, payload)
    user = accounts.lock_user(db, user.id, request)
    security = accounts.security_for(db, user)
    if security.subject or claims.get('email_verified') is not True or str(claims.get('email')).lower() != user.email:
        raise HTTPException(400, 'Use a verified provider email that matches this account.')
    security.issuer, security.subject = claims['iss'], claims['sub']
    audit(db, user.id, 'sso.linked')
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, 'This identity is already linked.') from exc


@router.post('/unlink', status_code=204)
def unlink(body: Proof, request: Request, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    security = accounts.reauthenticate(db, user, request, body.password, body.code)
    security.issuer = security.subject = None
    accounts.revoke_others(db, user.id, request.state.session_id)
    audit(db, user.id, 'sso.unlinked')
    db.commit()


@router.post('/finish')
async def finish(body: Callback, db: Session = Depends(get_db)):
    _, payload = accounts.take_challenge(db, 'oidc-login', body.state)
    db.commit()
    claims = await exchange(body, payload)
    user = db.query(User).join(AccountSecurity).filter(AccountSecurity.issuer == claims['iss'],
        AccountSecurity.subject == claims['sub']).with_for_update().first()
    if not user:
        raise HTTPException(403, 'Sign in with your password and link this identity in Security first.')
    if accounts.security_for(db, user).totp_encrypted:
        token = accounts.challenge(db, 'oidc-factor', user.id, {}, minutes=5)
        db.commit()
        return {'challenge': token}
    return accounts.issue_session(db, user, 'sso')


@router.post('/factor', response_model=TokenOut)
def factor(body: Factor, request: Request, db: Session = Depends(get_db)):
    configured()
    limits.take('sso-factor:' + limits.client_ip(request), (10, 900), 'Too many verification attempts.')
    from app.security import hash_api_key
    row = db.get(AuthChallenge, hash_api_key(body.challenge))
    if not row or row.purpose != 'oidc-factor':
        raise HTTPException(400, 'Start sign-in again.')
    limits.take('sso-account:' + row.user_id, (5, 900), 'Too many verification attempts.')
    user = accounts.lock_user(db, row.user_id)
    accounts.take_challenge(db, 'oidc-factor', body.challenge, user.id)
    security = accounts.security_for(db, user)
    if not security.totp_encrypted or security.issuer != settings.OIDC_ISSUER:
        raise HTTPException(400, 'Sign-in settings changed. Start again.')
    accounts.require_factor(db, security, body.code)
    limits.forget(db, 'sso-account:' + user.id)
    return accounts.issue_session(db, user, 'sso_mfa')
