"""Metadata-only JSON logging, exception grouping and retryable operational alerts."""
import hashlib
import json
import logging
import traceback
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
from sqlalchemy.orm import Session

from app.audit import audit
from app.config import settings
from app.db import SessionLocal
from app.limits import bucket, insert_for
from app.models import AuthChallenge, LoginSession, OpsEvent, RateWindow, now

log = logging.getLogger('aegentix.ops')


class JsonFormatter(logging.Formatter):
    def format(self, record):
        event = {'time': datetime.fromtimestamp(record.created, timezone.utc).isoformat(),
                 'level': record.levelname, 'source': record.name}
        # Only our own fixed message templates and explicit metadata are safe to emit.
        # HTTP client, access and SQL logs can contain signed URLs, provider data or query strings.
        if record.name.startswith('aegentix.'):
            event['event'] = record.getMessage()
            for key in ('request_id', 'method', 'route', 'status', 'elapsed_ms', 'error_type', 'location', 'alert_key'):
                if hasattr(record, key):
                    event[key] = getattr(record, key)
        else:
            event['event'] = 'library_log'
        if record.exc_info and record.exc_info[0]:
            event['error_type'] = record.exc_info[0].__name__
        return json.dumps(event, separators=(',', ':'))


def configure_logging():
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers[:] = [handler]
    root.setLevel(logging.INFO)
    for name in ('uvicorn', 'uvicorn.error', 'uvicorn.access', 'httpx', 'httpcore', 'openai', 'sqlalchemy'):
        logger = logging.getLogger(name)
        logger.handlers.clear()
        logger.propagate = True
        logger.setLevel(logging.WARNING)


def queue_alert(db: Session, key: str, message: str) -> None:
    result = db.execute(insert_for(db, OpsEvent).values(key=key, message=message[:500])
                        .on_conflict_do_nothing(index_elements=['key']).returning(OpsEvent.key))
    if result.scalar_one_or_none():
        log.warning(message, extra={'alert_key': key})


def report_exception(where: str, exc: BaseException, request_id: str = '') -> None:
    frames = traceback.extract_tb(exc.__traceback__)
    location = f'{Path(frames[-1].filename).name}:{frames[-1].lineno}' if frames else 'unknown'
    kind = type(exc).__name__
    log.error('exception', extra={'route': where, 'error_type': kind, 'request_id': request_id, 'location': location})
    group = hashlib.sha256(f'{where}/{location}/{kind}'.encode()).hexdigest()[:24]
    try:
        with SessionLocal.begin() as db:
            queue_alert(db, f'error:{group}:{int(now().timestamp()) // 300}',
                        f'Aegentix encountered {kind} in {where} ({location}). Request ID {request_id or "worker"}.')
    except Exception:
        # Database outages are reported by the independent uptime check and structured logs.
        log.error('exception_alert_unavailable')


def prune_expired():
    with SessionLocal.begin() as db:
        moment = now()
        for model in (RateWindow, LoginSession, AuthChallenge):
            db.query(model).filter(model.expires_at <= moment).delete(synchronize_session=False)
        db.query(OpsEvent).filter(OpsEvent.created_at < moment - timedelta(days=30),
                                  ~OpsEvent.key.startswith('mail-ready:')).delete(synchronize_session=False)


def claim_alerts(activation_key: str = ''):
    with SessionLocal.begin() as db:
        rows = db.query(OpsEvent).filter(OpsEvent.delivered_at.is_(None), OpsEvent.next_attempt <= now(),
                (~OpsEvent.key.startswith('mail-ready:')) | (OpsEvent.key == activation_key),
                OpsEvent.attempts < 8).order_by(OpsEvent.created_at).limit(10).with_for_update(skip_locked=True).all()
        for row in rows:
            row.attempts += 1
            row.next_attempt = now() + timedelta(seconds=min(3600, 60 * 2 ** row.attempts))
        return [(row.key, row.message) for row in rows]


async def send_email(client: httpx.AsyncClient, to: str, subject: str, message: str, key: str = '') -> None:
    headers = {'Authorization': 'Bearer ' + settings.RESEND_API_KEY, 'User-Agent': 'Aegentix-mail/1.0'}
    if key:
        headers['Idempotency-Key'] = 'aegentix/' + hashlib.sha256(key.encode()).hexdigest()
    response = await client.post('https://api.resend.com/emails', headers=headers,
        json={'from': settings.mail_sender, 'to': [to], 'subject': subject, 'text': message})
    response.raise_for_status()


def delivery_failure(exc: httpx.HTTPError) -> str:
    """Map provider failures to fixed operational labels. Never retain responses or addresses."""
    if isinstance(exc, httpx.TimeoutException):
        return 'timeout'
    if not isinstance(exc, httpx.HTTPStatusError):
        return 'connection'
    status = exc.response.status_code
    try:
        body = exc.response.json()
    except (ValueError, UnicodeError):
        body = None
    if isinstance(body, dict):
        name, detail = body.get('name'), str(body.get('message', '')).lower()
        if 'only send testing emails' in detail:
            return 'test_recipient'
        if 'domain is not verified' in detail:
            return 'unverified_domain'
        if 'api key is invalid' in detail:
            return 'invalid_key'
        if name in ('invalid_permission', 'restricted_api_key', 'suspended_api_key', 'missing_api_key',
                    'invalid_from_address', 'rate_limit_exceeded', 'daily_quota_exceeded', 'monthly_quota_exceeded'):
            return name
    return f'http_{status}'


async def deliver_alerts() -> None:
    if not settings.alert_mail_enabled and not settings.OPS_WEBHOOK_URL.startswith('https://'):
        return
    activation_key = ''
    if settings.alert_mail_enabled:
        # One activation notice per destination, even when several workers start at once.
        destination = bucket('mail:' + settings.OPS_ALERT_EMAIL.lower() + '/' + settings.mail_sender)
        activation_key = 'mail-ready:' + destination
        with SessionLocal.begin() as db:
            queue_alert(db, activation_key,
                        'Aegentix alerts are enabled. This address will receive application error and usage notifications.')
    async with httpx.AsyncClient(timeout=12, follow_redirects=False) as client:
        for key, message in claim_alerts(activation_key):
            try:
                if settings.alert_mail_enabled:
                    subject = {'error': 'Aegentix application error', 'mail-ready': 'Aegentix alerts enabled'}.get(
                        key.split(':')[0], 'Aegentix usage alert')
                    await send_email(client, settings.OPS_ALERT_EMAIL, subject, message, key)
                else:
                    response = await client.post(settings.OPS_WEBHOOK_URL, json={'text': message, 'content': message})
                    response.raise_for_status()
            except httpx.HTTPError as exc:
                reason = delivery_failure(exc)
                log.warning('alert_delivery_failed', extra={'alert_key': key, 'error_type': reason})
                if key == activation_key:
                    with SessionLocal.begin() as db:
                        audit(db, 'system', 'ops.mail.failed.' + reason)
                continue
            with SessionLocal.begin() as db:
                db.query(OpsEvent).filter_by(key=key).update({'delivered_at': now()})
                if key == activation_key:
                    audit(db, 'system', 'ops.mail.accepted')
