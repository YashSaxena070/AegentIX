"""The token monitor: where Aegentix's own LLM tokens go, and how close you are to the limits."""

import math
from collections import defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app import usage
from app.config import settings
from app.db import get_db
from app.deps import current_user
from app.models import Agent, LlmUsage, Run, User, now
from app.schemas import UsageAgent, UsageDay, UsageOut

router = APIRouter(tags=["Usage"])


@router.get("/usage", response_model=UsageOut)
def get_usage(days: int = Query(14, ge=1, le=90), user: User = Depends(current_user), db: Session = Depends(get_db)):
    first_day = usage.start_of_today() - timedelta(days=days - 1)
    # shortcut: adds up rows in Python. Fine for thousands of calls a day per user.
    rows = (
        db.query(LlmUsage.created_at, LlmUsage.purpose, LlmUsage.agent_id, LlmUsage.cached,
                 LlmUsage.prompt_tokens, LlmUsage.completion_tokens)
        .filter(LlmUsage.user_id == user.id, LlmUsage.created_at >= first_day).all()
    )

    by_day = {(first_day + timedelta(days=i)).date().isoformat(): UsageDay(date="", by_purpose={}, cached=0) for i in range(days)}
    by_agent: dict[str | None, int] = defaultdict(int)
    paid_prompt = paid_completion = saved = today_calls = today_cached = 0
    today = usage.start_of_today().date().isoformat()

    for created_at, purpose, agent_id, cached, prompt, completion in rows:
        day = by_day.get(created_at.date().isoformat())
        tokens = prompt + completion
        if created_at.date().isoformat() == today:
            today_calls += 1
            today_cached += cached
        if day is None:
            continue
        if cached:
            day.cached += tokens
            saved += tokens
            continue
        day.by_purpose[purpose] = day.by_purpose.get(purpose, 0) + tokens
        by_agent[agent_id] += tokens
        paid_prompt += prompt
        paid_completion += completion
    for date, day in by_day.items():
        day.date = date

    names = dict(db.query(Agent.id, Agent.name).filter(Agent.id.in_([a for a in by_agent if a])).all())
    agents = sorted(
        (UsageAgent(agent_id=a, name=names.get(a, "Deleted agent") if a else "Other", tokens=t) for a, t in by_agent.items()),
        key=lambda a: -a.tokens,
    )
    priced = settings.LLM_PRICE_INPUT_PER_M or settings.LLM_PRICE_OUTPUT_PER_M
    runs_last_hour = db.query(func.count(Run.id)).join(Agent, Agent.id == Run.agent_id).filter(
        Agent.owner_id == user.id, Run.created_at >= now() - timedelta(hours=1)
    ).scalar()

    return UsageOut(
        provider_retry_after=math.ceil(usage.cooldown_seconds(db)),
        alert_percent=settings.LLM_ALERT_PERCENT,
        today_tokens=usage.tokens_today(db, user.id),
        daily_budget=settings.DAILY_TOKEN_BUDGET,
        today_calls=today_calls,
        today_cached_calls=today_cached,
        period_tokens=paid_prompt + paid_completion,
        period_saved=saved,
        period_cost=round(usage.cost(paid_prompt, paid_completion), 4) if priced else None,
        days=list(by_day.values()),
        by_agent=agents,
        purposes=usage.PURPOSES,
        limits={
            "runs_per_hour": settings.RUNS_PER_HOUR,
            "test_writes_per_hour": settings.TEST_WRITES_PER_HOUR,
            "llm_requests_per_minute": settings.LLM_REQUESTS_PER_MINUTE,
            "cache_hours": settings.LLM_CACHE_HOURS,
            "parallel_tests": settings.PARALLEL_TESTS,
        },
        runs_last_hour=runs_last_hour,
    )
