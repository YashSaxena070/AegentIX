"""Keeps Aegentix's own LLM bill under control.

Every call to our LLM (see app/llm.py) goes through here:
  * it is recorded: tokens, what it was for, and which user / agent / run it served;
  * an identical call made in the last LLM_CACHE_HOURS is answered from the cache, for free,
    so running the same tests again does not pay for the same answers twice;
  * each user has a daily token budget;
  * the whole server stays under LLM_REQUESTS_PER_MINUTE.

Starting runs and writing tests are also limited per hour (check_can_start_run,
check_can_write_tests), so a script stuck in a loop cannot run up a bill.
"""

import asyncio
import hashlib
import json
import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app import limits, operations
from app.config import settings
from app.db import SessionLocal
from app.models import Agent, LlmCache, LlmUsage, ProviderCooldown, Run, now

PURPOSES = {
    "simulated_user": "Simulated user",
    "judge": "Judge",
    "simulated_agent": "Simulated agent",
    "sandbox": "Sandbox tools",
    "test_generation": "Writing tests",
    "test_import": "Importing tests",
    "diagnosis": "Failure analysis",
}


@dataclass
class Meter:
    """Says who an LLM call is for, so its tokens are counted in the right place."""

    user_id: str
    purpose: str
    agent_id: str | None = None
    run_id: str | None = None
    result_id: str | None = None
    use_cache: bool = True

    def for_purpose(self, purpose: str) -> "Meter":
        return Meter(self.user_id, purpose, self.agent_id, self.run_id, self.result_id, self.use_cache)


class LimitReached(Exception):
    """A budget or rate limit stops this action. The message says which and when it resets."""


def start_of_today() -> datetime:
    return datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)


# --- Recording ---------------------------------------------------------------


def record(meter: Meter, prompt_tokens: int, completion_tokens: int, cached: bool) -> None:
    with SessionLocal() as db:
        db.add(LlmUsage(
            user_id=meter.user_id, agent_id=meter.agent_id, run_id=meter.run_id, result_id=meter.result_id,
            purpose=meter.purpose, model=settings.LLM_MODEL,
            prompt_tokens=prompt_tokens, completion_tokens=completion_tokens, cached=cached,
        ))
        db.commit()
    if not cached:
        try:
            with SessionLocal.begin() as db:
                check_spending(db, meter.user_id)
        except Exception as exc:
            # A paid response remains billed and usable during an alerting outage.
            operations.report_exception('spending.check', exc)


def check_spending(db: Session, user_id: str) -> None:
    today = start_of_today()
    day = today.date().isoformat()
    percent = settings.LLM_ALERT_PERCENT
    if settings.DAILY_TOKEN_BUDGET and tokens_today(db, user_id) * 100 >= settings.DAILY_TOKEN_BUDGET * percent:
        operations.queue_alert(db, f'user:{day}:{user_id}',
                               f'Aegentix user {user_id} reached {percent}% of the daily token budget on {day} UTC.')
    if not settings.SERVER_DAILY_TOKEN_BUDGET and not settings.LLM_DAILY_SPEND_ALERT_USD:
        return
    inputs, outputs = db.query(func.sum(LlmUsage.prompt_tokens), func.sum(LlmUsage.completion_tokens)).filter(
        LlmUsage.cached.is_(False), LlmUsage.created_at >= today).one()
    tokens = (inputs or 0) + (outputs or 0)
    if settings.SERVER_DAILY_TOKEN_BUDGET and tokens * 100 >= settings.SERVER_DAILY_TOKEN_BUDGET * percent:
        operations.queue_alert(db, f'server:{day}', f'Aegentix reached {percent}% of the server token budget on {day} UTC.')
    spend = cost(inputs or 0, outputs or 0)
    if settings.LLM_DAILY_SPEND_ALERT_USD and spend >= settings.LLM_DAILY_SPEND_ALERT_USD:
        operations.queue_alert(db, f'spend:{day}', f'Aegentix estimated model spend reached ${spend:.2f} on {day} UTC.')


def tokens_today(db: Session, user_id: str | None) -> int:
    """Tokens actually paid for today (cache hits are free). user_id=None counts every user."""
    query = db.query(func.sum(LlmUsage.prompt_tokens + LlmUsage.completion_tokens)).filter(
        LlmUsage.created_at >= start_of_today(), LlmUsage.cached.is_(False)
    )
    if user_id is not None:
        query = query.filter(LlmUsage.user_id == user_id)
    return query.scalar() or 0


def tokens_for(db: Session, column, value: str, cached: bool = False) -> int:
    """Tokens for one run (column=LlmUsage.run_id) or one result (LlmUsage.result_id):
    paid ones, or with cached=True the ones the cache saved."""
    total = db.query(func.sum(LlmUsage.prompt_tokens + LlmUsage.completion_tokens)).filter(
        column == value, LlmUsage.cached.is_(cached)
    ).scalar()
    return total or 0


def cost(prompt_tokens: int, completion_tokens: int) -> float:
    return (prompt_tokens * settings.LLM_PRICE_INPUT_PER_M + completion_tokens * settings.LLM_PRICE_OUTPUT_PER_M) / 1e6


# --- Budget and limits -------------------------------------------------------


def check_budget(user_id: str) -> None:
    with SessionLocal() as db:
        used = tokens_today(db, user_id) if settings.DAILY_TOKEN_BUDGET else 0
        server_used = tokens_today(db, None) if settings.SERVER_DAILY_TOKEN_BUDGET else 0
    if settings.SERVER_DAILY_TOKEN_BUDGET and server_used >= settings.SERVER_DAILY_TOKEN_BUDGET:
        raise LimitReached(
            "The server's daily token budget is used up for everyone. "
            "It resets at midnight UTC, or the admin can raise SERVER_DAILY_TOKEN_BUDGET."
        )
    if settings.DAILY_TOKEN_BUDGET and used >= settings.DAILY_TOKEN_BUDGET:
        raise LimitReached(
            f"Daily token budget used up ({used:,} of {settings.DAILY_TOKEN_BUDGET:,} tokens). "
            "It resets at midnight UTC, or raise DAILY_TOKEN_BUDGET."
        )


def check_can_start_run(db: Session, user_id: str) -> None:
    check_budget(user_id)
    an_hour_ago = now() - timedelta(hours=1)
    runs = db.query(func.count(Run.id)).join(Agent, Agent.id == Run.agent_id).filter(
        Agent.owner_id == user_id, Run.created_at >= an_hour_ago
    ).scalar()
    if runs >= settings.RUNS_PER_HOUR or limits.reserve(db, 'runs:' + user_id, (settings.RUNS_PER_HOUR, 3600)):
        raise LimitReached(f"You started {runs} runs in the last hour (limit {settings.RUNS_PER_HOUR}). Try again later.")


def check_can_write_tests(db: Session, user_id: str) -> None:
    check_budget(user_id)
    an_hour_ago = now() - timedelta(hours=1)
    writes = db.query(func.count(LlmUsage.id)).filter(
        LlmUsage.user_id == user_id, LlmUsage.created_at >= an_hour_ago,
        LlmUsage.purpose.in_(["test_generation", "test_import"]),
    ).scalar()
    if writes >= settings.TEST_WRITES_PER_HOUR or limits.reserve(db, 'writes:' + user_id, (settings.TEST_WRITES_PER_HOUR, 3600)):
        raise LimitReached(
            f"Tests were written {writes} times in the last hour (limit {settings.TEST_WRITES_PER_HOUR}). Try again later."
        )


# --- Cache -------------------------------------------------------------------


def cache_key(user_id: str, request: dict) -> str:
    """Each user has their own cache entries, so nobody is served an answer made for someone else."""
    payload = json.dumps([user_id, settings.LLM_MODEL, request], sort_keys=True, default=str)
    return hashlib.sha256(payload.encode()).hexdigest()


def cache_get(key: str) -> dict | None:
    if not settings.LLM_CACHE_HOURS:
        return None
    with SessionLocal() as db:
        row = db.get(LlmCache, key)
        fresh_after = now() - timedelta(hours=settings.LLM_CACHE_HOURS)
        if row and _aware(row.created_at) >= fresh_after:
            return row.response
    return None


def cache_put(key: str, response: dict) -> None:
    if not settings.LLM_CACHE_HOURS:
        return
    with SessionLocal() as db:
        db.merge(LlmCache(key=key, response=response, created_at=now()))
        db.commit()


def prune_cache() -> None:
    """Deletes expired cache entries. Called by the background worker."""
    with SessionLocal() as db:
        db.query(LlmCache).filter(LlmCache.created_at < now() - timedelta(hours=max(settings.LLM_CACHE_HOURS, 1))).delete()
        db.commit()


def _aware(moment: datetime) -> datetime:
    # SQLite returns naive datetimes; they are stored in UTC.
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


# --- Requests per minute -----------------------------------------------------

def provider_key() -> str:
    return limits.bucket('provider:' + settings.LLM_BASE_URL.rstrip('/') + '/' + settings.LLM_MODEL)


def set_cooldown(seconds: float) -> None:
    until = now() + timedelta(seconds=min(seconds, 7 * 86400))
    with SessionLocal.begin() as db:
        insert = limits.insert_for(db, ProviderCooldown).values(key=provider_key(), until=until)
        db.execute(insert.on_conflict_do_update(index_elements=['key'], set_={'until': until},
                                               where=ProviderCooldown.until < until))


def cooldown_seconds(db: Session) -> float:
    row = db.get(ProviderCooldown, provider_key())
    return max(0.0, (_aware(row.until) - now()).total_seconds()) if row else 0.0


async def wait_for_request_slot() -> int:
    """Reserve each network attempt across all workers. Return an active provider pause immediately."""
    while True:
        with SessionLocal.begin() as db:
            remaining = cooldown_seconds(db)
            if remaining:
                return math.ceil(remaining)
            wait = limits.reserve(db, 'llm:requests', (settings.LLM_REQUESTS_PER_MINUTE, 60))
        if not wait:
            return 0
        await asyncio.sleep(wait + 0.01)
