"""Operational defaults and shared controls, exercised without real providers or mail."""
import json
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import httpx
from fastapi import HTTPException
from starlette.requests import Request

from app import limits, operations, usage
from app.config import PRODUCTION_API, PRODUCTION_MAIL_FROM, PRODUCTION_REPO, settings
from app.db import SessionLocal
from app.models import AuditEvent, AuthChallenge, LoginSession, OpsEvent, RateWindow, now


def test_shared_rate_reservations_and_expiry():
    def reserve_once(_):
        try:
            limits.take('shared:test@example.com', (3, 60), 'Wait')
            return True
        except HTTPException as exc:
            assert exc.status_code == 429 and 0 < int(exc.headers['Retry-After']) <= 60
            return False
    with ThreadPoolExecutor(max_workers=6) as pool:
        assert sum(pool.map(reserve_once, range(12))) == 3
    with SessionLocal.begin() as db:
        row = db.query(RateWindow).one()
        assert len(row.events) == 3 and 'example.com' not in row.key
        row.expires_at = now() - timedelta(seconds=1)
    operations.prune_expired()
    assert reserve_once(None)


def test_proxy_address_uses_only_configured_hop(monkeypatch):
    def request(host):
        return Request({'type': 'http', 'client': (host, 1234), 'headers': [(b'x-real-ip', b'192.0.2.11')]})
    monkeypatch.setattr(settings, 'TRUSTED_PROXY_CIDRS', '127.0.0.1/32')
    assert limits.client_ip(request('127.0.0.1')) == '192.0.2.11'
    assert limits.client_ip(request('192.0.2.14')) == '192.0.2.14'
    monkeypatch.setattr(settings, 'RENDER', True)
    edge = Request({'type': 'http', 'client': ('10.1.1.2', 1234), 'headers': [
        (b'cf-ray', b'example'), (b'cf-connecting-ip', b'203.0.113.11'),
        (b'x-forwarded-for', b'192.0.2.4, 203.0.113.11, 192.0.2.20')]})
    assert limits.client_ip(edge) == '203.0.113.11'


def test_alert_thresholds_exclude_cached_and_deduplicate(client, auth, monkeypatch):
    user_id = client.get('/api/auth/me', headers=auth).json()['id']
    for field, value in {'DAILY_TOKEN_BUDGET': 100, 'SERVER_DAILY_TOKEN_BUDGET': 100, 'LLM_ALERT_PERCENT': 80,
                         'LLM_PRICE_INPUT_PER_M': 1000, 'LLM_DAILY_SPEND_ALERT_USD': 0.08}.items():
        monkeypatch.setattr(settings, field, value)
    meter = usage.Meter(user_id, 'judge')
    usage.record(meter, 500, 0, True)
    usage.record(meter, 79, 0, False)
    with SessionLocal() as db:
        assert db.query(OpsEvent).count() == 0
    usage.record(meter, 1, 0, False)
    usage.record(meter, 1, 0, False)
    with SessionLocal() as db:
        rows = db.query(OpsEvent).all()
        assert len(rows) == 3
        assert {row.key.split(':')[0] for row in rows} == {'user', 'server', 'spend'}
    usage.set_cooldown(200)
    usage.set_cooldown(20)
    data = client.get('/api/usage', headers=auth).json()
    assert 170 <= data['provider_retry_after'] <= 200
    assert data['alert_percent'] == 80 and data['today_tokens'] == 81


async def test_exception_privacy_and_email_retry(monkeypatch, caplog):
    with caplog.at_level(logging.WARNING):
        for _ in range(2):
            try:
                raise ValueError('never log this payload')
            except ValueError as exc:
                operations.report_exception('/api/test/{item}', exc, 'reference')
    formatter = operations.JsonFormatter()
    events = [formatter.format(record) for record in caplog.records if record.name == 'aegentix.ops']
    assert events and 'never log' not in str(events)
    assert any(json.loads(line).get('request_id') == 'reference' for line in events)
    await operations.deliver_alerts()
    with SessionLocal() as db:
        event = db.query(OpsEvent).one()
        assert event.attempts == 0 and 'never log' not in event.message
    sent, confirmations = [], []
    def respond(request):
        assert str(request.url) == 'https://api.resend.com/emails'
        body = json.loads(request.content)
        assert body['to'] == ['alerts@example.com'] and body['from'] == 'ops@example.com'
        if body['subject'] == 'Aegentix alerts enabled':
            confirmations.append(body['text'])
            return httpx.Response(200, json={'id': 'test'})
        assert 'reference' in body['text'] and 'never log' not in body['text']
        sent.append(request.headers['idempotency-key'])
        return httpx.Response(503 if len(sent) == 1 else 200, json={'id': 'test'})
    original = httpx.AsyncClient
    monkeypatch.setattr(settings, 'RESEND_API_KEY', 'test-key')
    monkeypatch.setattr(settings, 'OPS_ALERT_EMAIL', 'alerts@example.com')
    monkeypatch.setattr(settings, 'RECOVERY_FROM', 'ops@example.com')
    monkeypatch.setattr(operations.httpx, 'AsyncClient', lambda **kw: original(transport=httpx.MockTransport(respond), **kw))
    await operations.deliver_alerts()
    await operations.deliver_alerts()
    with SessionLocal.begin() as db:
        row = db.query(OpsEvent).filter(OpsEvent.key.startswith('error:')).one()
        assert row.attempts == 1 and row.delivered_at is None
        row.next_attempt = now() - timedelta(seconds=1)
    await operations.deliver_alerts()
    await operations.deliver_alerts()
    assert len(sent) == 2 and sent[0] == sent[1] and len(confirmations) == 1
    with SessionLocal() as db:
        assert all(row.delivered_at for row in db.query(OpsEvent))


async def test_sender_selection_and_private_activation_diagnostics(monkeypatch, caplog):
    for name, value in dict(RECOVERY_FROM='Test <onboarding@resend.dev>', OPS_ALERT_EMAIL='operator@example.com',
                            RESEND_API_KEY='mock-secret', APP_ENV='production', RENDER=True,
                            RENDER_GIT_REPO_SLUG=PRODUCTION_REPO, RENDER_GIT_BRANCH='main',
                            RENDER_EXTERNAL_URL=PRODUCTION_API, PUBLIC_API_URL=PRODUCTION_API).items():
        monkeypatch.setattr(settings, name, value)
    assert settings.mail_sender == PRODUCTION_MAIL_FROM and not settings.test_mail_sender
    for name, value in [('APP_ENV', 'development'), ('RENDER_EXTERNAL_URL', 'https://preview.example.com'),
                        ('RENDER_GIT_BRANCH', 'other'), ('RENDER_GIT_REPO_SLUG', 'test/fork')]:
        with monkeypatch.context() as scoped:
            scoped.setattr(settings, name, value)
            assert settings.mail_sender == settings.RECOVERY_FROM and settings.test_mail_sender
    calls = []
    def respond(request):
        calls.append(json.loads(request.content)['from'])
        if len(calls) == 1:
            return httpx.Response(403, json={'name': 'validation_error',
                'message': 'The private.example.com domain is not verified. mock-secret'})
        return httpx.Response(200, json={'id': 'sent'})
    original = httpx.AsyncClient
    monkeypatch.setattr(operations.httpx, 'AsyncClient', lambda **kw: original(transport=httpx.MockTransport(respond), **kw))
    with caplog.at_level(logging.WARNING):
        await operations.deliver_alerts()
    assert 'mock-secret' not in caplog.text and 'private.example.com' not in caplog.text
    with SessionLocal.begin() as db:
        assert db.query(AuditEvent).one().action == 'ops.mail.failed.unverified_domain'
        db.query(OpsEvent).one().next_attempt = now() - timedelta(seconds=1)
    monkeypatch.setattr(settings, 'RECOVERY_FROM', 'custom@example.com')
    await operations.deliver_alerts()
    await operations.deliver_alerts()
    assert calls == [PRODUCTION_MAIL_FROM, 'custom@example.com']
    with SessionLocal() as db:
        assert db.query(AuditEvent).filter_by(action='ops.mail.accepted', actor_id='system').count() == 1
        assert db.query(OpsEvent).filter(OpsEvent.delivered_at.is_not(None)).count() == 1


def test_expiry_removes_only_old_rows(auth):
    past = now() - timedelta(days=31)
    with SessionLocal.begin() as db:
        db.add(AuthChallenge(digest='test', purpose='reset', expires_at=past))
        db.add(OpsEvent(key='test', message='old', created_at=past))
        db.add(OpsEvent(key='new', message='new'))
    operations.prune_expired()
    with SessionLocal() as db:
        assert db.query(LoginSession).count() == 1
        assert db.query(AuthChallenge).count() == 0
        assert db.query(OpsEvent).one().key == 'new'
