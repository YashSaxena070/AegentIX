"""Offline workload identity, export and delivery tests with synthetic keys and records."""
import hashlib
import json
import time

import httpx
import jwt
import pyrage
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException

from app.config import settings
from app.routes import backup

REVISION = 'c' * 40
URL = '/api' + backup.PATH


@pytest.fixture
def hosted(monkeypatch, tmp_path):
    for name, value in {'APP_ENV': 'production', 'RENDER': True, 'RENDER_GIT_REPO_SLUG': backup.REPOSITORY,
                        'RENDER_GIT_BRANCH': 'main', 'RENDER_EXTERNAL_URL': backup.ORIGIN,
                        'PUBLIC_API_URL': backup.ORIGIN, 'RENDER_GIT_COMMIT': REVISION,
                        'ACTIONS_BACKUP_ENABLED': True}.items():
        monkeypatch.setattr(settings, name, value)
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key()))
    def keys(url, **kwargs):
        assert url == backup.ISSUER + '/.well-known/jwks'
        return httpx.Response(200, request=httpx.Request('GET', url),
                              json={'keys': [{**jwk, 'kid': 'fixture', 'alg': 'RS256', 'use': 'sig'}]})
    monkeypatch.setattr(backup.httpx, 'get', keys)
    backup._signing_keys.cache_clear()
    def sign(**overrides):
        now = int(time.time())
        claims = {'iss': backup.ISSUER, 'sub': 'repo:' + backup.REPOSITORY + ':ref:refs/heads/main',
                  'aud': backup.AUDIENCE, 'jti': 'fixture', 'nbf': now - 10, 'iat': now, 'exp': now + 300,
                  'repository': backup.REPOSITORY, 'repository_id': '1341739055', 'repository_owner_id': '140833308',
                  'repository_visibility': 'private', 'runner_environment': 'github-hosted', 'ref': 'refs/heads/main',
                  'ref_type': 'branch', 'workflow_ref': backup.WORKFLOW, 'workflow_sha': REVISION, 'sha': REVISION,
                  'run_id': '12345', 'run_attempt': '1', 'event_name': 'schedule'}
        return jwt.encode({**claims, **overrides}, key, algorithm='RS256', headers={'kid': 'fixture'})
    recipient = tmp_path / 'recipient.txt'
    offline = backup.archive.Identity.generate()
    recipient.write_text(str(offline.to_public()))
    monkeypatch.setattr(backup, 'RECIPIENT', recipient)
    yield sign, offline
    backup._signing_keys.cache_clear()


def test_identity_scope_and_expiry(hosted):
    sign, _ = hosted
    for event in ('schedule', 'workflow_dispatch', 'push'):
        assert backup.verified_run(sign(event_name=event)) == '12345/1'
    for override in ({'aud': 'different-service'}, {'repository_id': '1'}, {'repository_owner_id': '1'},
                     {'repository_visibility': 'public'}, {'ref': 'refs/heads/develop'}, {'event_name': 'pull_request'},
                     {'runner_environment': 'self-hosted'}, {'workflow_ref': 'different-workflow'},
                     {'job_workflow_ref': 'different-workflow'}, {'sha': 'a' * 40}, {'workflow_sha': 'a' * 40},
                     {'iat': int(time.time()) - 500}, {'exp': int(time.time()) - 20}):
        with pytest.raises(HTTPException) as exc:
            backup.verified_run(sign(**override))
        assert exc.value.status_code == 403


def test_disabled_outside_production(client, monkeypatch, hosted):
    for name, value in [('ACTIONS_BACKUP_ENABLED', False), ('RENDER', False), ('RENDER_EXTERNAL_URL', 'https://example.com'),
                        ('RENDER_GIT_REPO_SLUG', 'example/fork'), ('RENDER_GIT_BRANCH', 'feature')]:
        with monkeypatch.context() as scoped:
            scoped.setattr(settings, name, value)
            assert client.post(URL).status_code == 404
    assert client.post(URL).status_code == 403


def test_only_encrypted_verified_file_is_returned(client, hosted, monkeypatch):
    sign, offline = hosted
    monkeypatch.setattr(settings, 'APP_URL', 'https://aegentix.vercel.app')
    monkeypatch.setattr(settings, 'OIDC_ISSUER', 'https://accounts.google.com')
    monkeypatch.setattr(settings, 'OIDC_CLIENT_SECRET', 'never-log-this')
    paths = []
    def create(path, source, recipients):
        assert source == settings.DATABASE_URL
        paths.append(path)
        path.write_bytes(pyrage.encrypt(b'synthetic record', recipients))
    def verify(path, identity):
        assert pyrage.decrypt(path.read_bytes(), [identity]) == b'synthetic record'
    monkeypatch.setattr(backup.archive, 'create', create)
    monkeypatch.setattr(backup.archive, 'verify', verify)
    headers = {'Authorization': 'Bearer ' + sign()}
    response = client.post(URL, headers=headers)
    assert response.status_code == 200
    assert response.headers['cache-control'] == 'no-store'
    assert response.headers['x-archive-revision'] == REVISION
    assert response.headers['x-missing-settings'] == 'OIDC_CLIENT_ID,RESEND_API_KEY,RECOVERY_FROM,OPS_ALERT_EMAIL'
    assert 'never-log-this' not in str(response.headers)
    assert response.headers['x-archive-sha256'] == hashlib.sha256(response.content).hexdigest()
    assert b'synthetic record' not in response.content
    assert pyrage.decrypt(response.content, [offline]) == b'synthetic record'
    assert not paths[0].exists()
    assert client.post(URL, headers=headers).status_code == 429
    assert len(paths) == 1


def test_failed_check_never_returns_archive(client, hosted, monkeypatch):
    sign, _ = hosted
    paths = []
    def create(path, source, recipients):
        paths.append(path)
        path.write_bytes(b'invalid archive contents')
    def verify(path, identity):
        raise ValueError('private diagnostic')
    monkeypatch.setattr(backup.archive, 'create', create)
    monkeypatch.setattr(backup.archive, 'verify', verify)
    response = client.post(URL, headers={'Authorization': 'Bearer ' + sign()})
    assert response.status_code == 503
    assert 'private diagnostic' not in response.text and 'invalid archive contents' not in response.text
    assert not paths[0].exists()
