"""Shared sliding-window limits. Each reservation is serialized by the database."""
import hashlib
import hmac
import ipaddress
import math
from datetime import timedelta

from fastapi import HTTPException, Request
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.config import settings
from app.db import SessionLocal
from app.models import RateWindow, now

LOGINS_PER_IP = (20, 900)
FAILED_LOGINS_PER_EMAIL = (5, 900)
SIGNUPS_PER_IP = (5, 3600)


def insert_for(db: Session, table):
    return (postgres_insert if db.get_bind().dialect.name == 'postgresql' else sqlite_insert)(table)


def bucket(key: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), key.encode(), hashlib.sha256).hexdigest()


def reserve(db: Session, key: str, limit: tuple[int, int]) -> float:
    """Return zero on success or seconds until the next slot. Caller commits the reservation."""
    count, seconds = limit
    if count <= 0:
        return 0
    digest = bucket(key)
    # INSERT also takes SQLite's writer lock before reading. PostgreSQL locks just this key.
    # The conflict path must acquire a lock too. Login success and expiry can delete a bucket.
    db.execute(insert_for(db, RateWindow).values(key=digest, events=[], expires_at=now())
               .on_conflict_do_update(index_elements=['key'], set_={'key': digest}))
    row = db.query(RateWindow).filter_by(key=digest).with_for_update().populate_existing().one()
    moment = now()
    recent = [event for event in row.events if event > moment.timestamp() - seconds]
    if len(recent) >= count:
        return max(0.001, recent[-count] + seconds - moment.timestamp())
    row.events = [*recent, moment.timestamp()]
    row.expires_at = moment + timedelta(seconds=seconds)
    db.flush()
    return 0


def take(key: str, limit: tuple[int, int], message: str) -> None:
    # Attempts must survive an authentication failure / rollback of the request session.
    with SessionLocal.begin() as db:
        wait = reserve(db, key, limit)
    if wait:
        raise HTTPException(429, message, headers={'Retry-After': str(math.ceil(wait))})


def forget(db: Session, key: str) -> None:
    db.query(RateWindow).filter_by(key=bucket(key)).delete()


def client_ip(request: Request) -> str:
    host = request.client.host if request.client else 'unknown'
    try:
        peer = ipaddress.ip_address(host)
        if settings.RENDER and peer.is_private and request.headers.get('cf-ray'):
            # Render's public service is behind Cloudflare. Ignore any client-supplied
            # prefix of the forwarded chain and prefer the edge's single address.
            address = request.headers.get('cf-connecting-ip') or request.headers.get('x-forwarded-for', '').split(',')[-1]
            return str(ipaddress.ip_address(address.strip()))
        networks = [ipaddress.ip_network(item.strip()) for item in settings.TRUSTED_PROXY_CIDRS.split(',') if item.strip()]
        if any(peer in network for network in networks):
            # The last trusted hop must overwrite this header, as the bundled nginx does.
            host = str(ipaddress.ip_address(request.headers.get('X-Real-IP', host)))
    except ValueError:
        pass
    return host
