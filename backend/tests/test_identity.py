"""Functional sign-in tests using synthetic accounts, a test signing key and no external services."""
import base64
import hashlib
import json
from datetime import timedelta
from urllib.parse import parse_qs, urlsplit

import httpx
import jwt
import pyotp
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from app.config import Settings, settings
from app.db import SessionLocal
from app.models import AccountSecurity, AuthChallenge, LoginSession, now
from app.routes import auth as auth_module, sso
from tests.conftest import signup

CREDS = {'email': 'ada@example.com', 'password': 'correct-horse'}
PROOF = {'password': CREDS['password']}


def login(client, **kwargs):
    return client.post('/api/auth/login', json={**CREDS, **kwargs})


def bearer(response):
    assert response.status_code == 200, response.text
    return {'Authorization': 'Bearer ' + response.json()['token']}


def enable(client, headers):
    enrollment = client.post('/api/auth/mfa/setup', json=PROOF, headers=headers)
    assert enrollment.status_code == 200, enrollment.text
    data = enrollment.json()
    assert base64.b64decode(data['qr'].split(',')[1]).startswith(b'\x89PNG')
    otp = pyotp.TOTP(data['secret'])
    payload = {'challenge': data['challenge'], 'code': otp.now()}
    valid = client.post('/api/auth/mfa/confirm', json=payload, headers=headers)
    assert valid.status_code == 200, valid.text
    assert client.post('/api/auth/mfa/confirm', json=payload, headers=headers).status_code == 400
    return data['secret'], valid.json()['codes']


def test_revoke_sessions_and_keep_machine_keys_separate(client, auth):
    other = signup(client, 'bob@example.com')
    second = bearer(login(client))
    def sessions(headers):
        return client.get('/api/auth/sessions', headers=headers)
    rows = sessions(auth).json()
    assert len(rows) == 2 and sum(row['current'] for row in rows) == 1
    with SessionLocal() as db:
        assert all(row.token_hash not in sessions(auth).text for row in db.query(LoginSession))
    path = '/api/auth/sessions/' + next(row['id'] for row in rows if not row['current'])
    assert client.delete(path, headers=other).status_code == 404
    assert client.delete(path, headers=auth).status_code == 204
    assert sessions(second).status_code == 401
    key = client.post('/api/api-keys', headers=auth, json={'name': 'machine'}).json()['key']
    machine = {'Authorization': 'Bearer ' + key}
    for url in ('/api/api-keys', '/api/auth/sessions', '/api/auth/security', '/api/auth/audit', '/api/organizations'):
        assert client.get(url, headers=machine).status_code == 403
    assert client.post('/api/auth/logout', headers=auth).status_code == 204
    assert sessions(auth).status_code == 401
    first, second = bearer(login(client)), bearer(login(client))
    assert client.delete('/api/auth/sessions', headers=first).status_code == 204
    assert sessions(first).status_code == sessions(second).status_code == 401
    assert sessions(other).status_code == 200
    assert client.get('/api/agents', headers=machine).status_code == 200


def test_expired_sessions_and_sensitive_validation(client, auth):
    with SessionLocal.begin() as db:
        db.query(LoginSession).one().expires_at = now() - timedelta(seconds=1)
    assert client.get('/api/auth/me', headers=auth).status_code == 401
    password = 'sensitive' * 10
    response = client.post('/api/auth/signup', json={**CREDS, 'name': 'Ada', 'password': password})
    assert response.status_code == 422 and password not in response.text
    assert response.headers['cache-control'] == 'no-store' and response.headers['x-request-id']


def test_enrollment_mfa_login_recovery_rotation_and_audit(client, auth):
    old = bearer(login(client))
    secret, codes = enable(client, auth)
    assert len(set(codes)) == 8
    assert client.get('/api/auth/me', headers=old).status_code == 401
    with SessionLocal() as db:
        security = db.query(AccountSecurity).one()
        assert secret not in security.totp_encrypted and codes[0] not in str(security.recovery_hashes)
        step = security.last_step
    assert login(client).status_code == 403
    assert login(client, code=pyotp.TOTP(secret).generate_otp(step)).status_code == 400
    next_code = pyotp.TOTP(secret).generate_otp(step + 1)
    assert login(client, code=next_code).status_code == 200
    assert login(client, code=next_code).status_code == 400
    assert login(client, code=codes[0]).status_code == 200
    assert login(client, code=codes[0]).status_code == 400
    assert client.get('/api/auth/security', headers=auth).json()['codes_left'] == 7
    res = client.post('/api/auth/recovery/codes', headers=auth, json={**PROOF, 'code': codes[1]})
    replacement = res.json()['codes'][0]
    assert login(client, code=codes[2]).status_code == 400
    assert client.post('/api/auth/mfa/disable', json={**PROOF, 'code': replacement}, headers=auth).status_code == 204
    assert login(client).status_code == 200
    history = client.get('/api/auth/audit', headers=auth)
    assert 'mfa.enabled' in history.text and 'mfa.disabled' in history.text
    assert secret not in history.text and codes[0] not in history.text


def test_code_reset_revokes_keys_and_sessions(client, auth):
    _, codes = enable(client, auth)
    key = client.post('/api/api-keys', headers=auth, json={'name': 'reset-test'}).json()['key']
    body = {**CREDS, 'password': 'new-password', 'code': codes[0]}
    path = '/api/auth/recovery/reset'
    assert client.post(path, json=body).status_code == 204
    assert client.post(path, json={**body, 'code': codes[1]}).status_code == 400
    assert client.get('/api/auth/me', headers=auth).status_code == 401
    assert client.get('/api/agents', headers={'Authorization': 'Bearer ' + key}).status_code == 401
    assert login(client).status_code == 401
    assert login(client, password='new-password').status_code == 200


async def test_email_link_expires_is_single_use_and_preserves_mfa(client, auth, monkeypatch):
    _, codes = enable(client, auth)
    links = []
    async def capture(email, link):
        links.append(link)
    monkeypatch.setattr(settings, 'RESEND_API_KEY', 'fake')
    monkeypatch.setattr(settings, 'RECOVERY_FROM', 'noreply@example.com')
    monkeypatch.setattr(auth_module, 'send_reset', capture)
    def request(email):
        return client.post('/api/auth/recovery/request', json={'email': email})
    known = request(CREDS['email'])
    assert known.status_code == 202 and known.json() == request('other@example.com').json()
    assert len(links) == 1 and '#reset=' in links[0]
    with SessionLocal.begin() as db:
        db.query(AuthChallenge).filter_by(purpose='reset').one().expires_at = now() - timedelta(seconds=5)
    def reset(code):
        return client.post('/api/auth/recovery/reset', json={**CREDS, 'token': links[-1].split('=')[-1], 'code': code})
    assert reset(codes[0]).status_code == 400
    request(CREDS['email'])
    assert reset('').status_code == 400
    assert reset(codes[0]).status_code == 204
    assert reset(codes[0]).status_code == 400
    assert login(client).status_code == 403


def test_signin_options_fail_closed(client):
    assert client.get('/api/auth/options').json() == {'sso': False, 'email_recovery': False}
    assert client.post('/api/auth/sso/start').status_code == 503


def test_resend_test_sender_limits_email_recovery(client, auth, monkeypatch):
    sent = []
    async def capture(email, link):
        sent.append(email)
    monkeypatch.setattr(auth_module, 'send_reset', capture)
    monkeypatch.setattr(settings, 'RECOVERY_FROM', 'Aegentix <onboarding@resend.dev>')
    monkeypatch.setattr(settings, 'RESEND_API_KEY', 'dummy')
    monkeypatch.setattr(settings, 'OPS_ALERT_EMAIL', 'operator@example.com')
    monkeypatch.setattr(settings, 'RENDER', False)
    assert client.get('/api/auth/options').json()['email_recovery_limited'] is True
    signup(client, 'operator@example.com')
    for email in (CREDS['email'], 'operator@example.com'):
        assert client.post('/api/auth/recovery/request', json={'email': email}).status_code == 202
    assert sent == ['operator@example.com']


def test_existing_render_spelling_and_canonical_precedence(client, monkeypatch):
    monkeypatch.delenv('OIDC_CLIENT_ID', raising=False)
    monkeypatch.setenv('OIDC_CLIEND_ID', '  fixture.apps.googleusercontent.com  ')
    config = dict(_env_file=None, APP_ENV='production', APP_URL=' https://aegentix.vercel.app ',
                  OIDC_ISSUER='https://accounts.google.com', OIDC_CLIENT_SECRET='test-secret',
                  RESEND_API_KEY='fixture', RECOVERY_FROM='support@example.com', OPS_ALERT_EMAIL='ops@example.com')
    deployed = Settings(**config)
    assert deployed.OIDC_CLIENT_ID == 'fixture.apps.googleusercontent.com'
    assert deployed.sso_enabled and deployed.alert_mail_enabled and deployed.recovery_mail_enabled
    assert deployed.missing_integration_settings == []
    monkeypatch.setattr(auth_module, 'settings', deployed)
    assert client.get('/api/auth/options').json() == {'sso': True, 'sso_provider': 'google', 'email_recovery': True}
    monkeypatch.setenv('OIDC_CLIENT_ID', 'canonical')
    assert Settings(**config).OIDC_CLIENT_ID == 'canonical'
    monkeypatch.setenv('OIDC_CLIENT_ID', '  ')
    deployed = Settings(**{**config, 'RECOVERY_FROM': '  '})
    assert not (deployed.sso_enabled or deployed.alert_mail_enabled or deployed.recovery_mail_enabled)
    assert deployed.missing_integration_settings == ['OIDC_CLIENT_ID', 'RECOVERY_FROM']


@pytest.fixture
def provider(monkeypatch):
    issuer = 'https://identity.example.com'
    monkeypatch.setattr(settings, 'OIDC_ISSUER', issuer)
    monkeypatch.setattr(settings, 'OIDC_CLIENT_ID', 'client')
    monkeypatch.setattr(settings, 'OIDC_CLIENT_SECRET', 'test-secret')
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key()))
    state = {'claims': {'iss': issuer, 'aud': 'client', 'sub': 'identity-1', 'email': CREDS['email'],
                        'email_verified': True, 'iat': int(now().timestamp()), 'exp': int(now().timestamp()) + 120}}
    def respond(request):
        if request.url.path.endswith('openid-configuration'):
            return httpx.Response(200, json={'issuer': issuer, 'authorization_endpoint': issuer + '/authorize',
                'token_endpoint': issuer + '/token', 'jwks_uri': issuer + '/keys'})
        if request.url.path == '/token':
            params = parse_qs(request.content.decode())
            challenge = base64.urlsafe_b64encode(hashlib.sha256(params['code_verifier'][0].encode()).digest()).rstrip(b'=').decode()
            assert challenge == state['pkce'] and params['redirect_uri'][0].endswith('/login')
            token = jwt.encode(state['claims'], key, algorithm='RS256', headers={'kid': 'test'})
            return httpx.Response(200, json={'id_token': token})
        assert request.url.path == '/keys'
        return httpx.Response(200, json={'keys': [{**jwk, 'kid': 'test', 'alg': 'RS256'}]})
    original = httpx.AsyncClient
    monkeypatch.setattr(sso.httpx, 'AsyncClient', lambda **kwargs: original(**kwargs, transport=httpx.MockTransport(respond)))
    return state


def test_verified_sso_link_and_login_require_explicit_identity_and_factor(client, auth, provider):
    path = '/api/auth/sso/'
    def start(link=False):
        response = client.post(path + ('link' if link else 'start'), headers=auth if link else {}, json=PROOF)
        assert response.status_code == 200, response.text
        params = parse_qs(urlsplit(response.json()['url']).query)
        assert params['code_challenge_method'] == ['S256']
        provider['claims']['nonce'] = params['nonce'][0]
        provider['pkce'] = params['code_challenge'][0]
        return {'code': 'authorization-code', 'state': response.json()['state']}
    assert client.post(path + 'finish', json=start()).status_code == 403
    bad = start(True)
    provider['claims']['nonce'] = 'other'
    assert client.post(path + 'link/finish', headers=auth, json=bad).status_code == 400
    link = start(True)
    assert client.post(path + 'link/finish', headers=auth, json=link).status_code == 204
    assert client.post(path + 'link/finish', headers=auth, json=link).status_code == 400
    fresh = bearer(client.post(path + 'finish', json=start()))
    assert client.get('/api/auth/me', headers=fresh).json()['email'] == CREDS['email']
    _, codes = enable(client, auth)
    response = client.post(path + 'finish', json=start()).json()
    assert 'token' not in response and 'challenge' in response
    payload = {**response, 'code': codes[0]}
    assert client.post(path + 'factor', json=payload).status_code == 200
    assert client.post(path + 'factor', json=payload).status_code == 400
    assert client.post(path + 'unlink', headers=auth, json={**PROOF, 'code': codes[1]}).status_code == 204
    assert client.post(path + 'finish', json=start()).status_code == 403
