"""Limits on login and sign-up, so nobody can guess passwords or create accounts in bulk.

Counts are kept in memory, per server process. # shortcut: with several backend
processes each keeps its own counts; move them to Redis or Postgres if you scale out.
"""

import ipaddress
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

LOGINS_PER_IP = (20, 15 * 60)  # 20 attempts per 15 minutes from one address
FAILED_LOGINS_PER_EMAIL = (5, 15 * 60)  # 5 wrong passwords per 15 minutes for one account
SIGNUPS_PER_IP = (5, 60 * 60)  # 5 new accounts per hour from one address

_events: dict[str, deque[float]] = defaultdict(deque)


def _recent(key: str, window: int) -> deque[float]:
    """Timestamps for `key` within the last `window` seconds (older ones are dropped)."""
    events = _events[key]
    cutoff = time.monotonic() - window
    while events and events[0] < cutoff:
        events.popleft()
    return events


def check(key: str, limit: tuple[int, int], message: str) -> None:
    """Raises 429 if `key` already reached its limit. Does not count this request."""
    count, window = limit
    events = _recent(key, window)
    if len(events) >= count:
        wait_minutes = max(1, round((events[0] + window - time.monotonic()) / 60))
        raise HTTPException(429, f"{message} Try again in {wait_minutes} minute{'s' if wait_minutes > 1 else ''}.")


def record(key: str) -> None:
    _events[key].append(time.monotonic())


def forget(key: str) -> None:
    _events.pop(key, None)


def client_ip(request: Request) -> str:
    """The caller's address. Behind our nginx (a private address) the real one is in X-Real-IP,
    which nginx overwrites, so a client cannot fake it."""
    host = request.client.host if request.client else "unknown"
    try:
        from_proxy = ipaddress.ip_address(host).is_private
    except ValueError:
        from_proxy = False
    if from_proxy and request.headers.get("X-Real-IP"):
        return request.headers["X-Real-IP"]
    return host
