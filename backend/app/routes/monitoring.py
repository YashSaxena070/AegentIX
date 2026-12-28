"""Passive, opt-in application outcomes. No replay or LLM calls at ingestion time."""
import hashlib
import math
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.deps import current_user, get_own_agent
from app.models import AgentVersion, Observation, TestCase, User, now
from app.privacy import mask
from app.schemas import Out, TestIn, TestOut

router = APIRouter(prefix='/agents/{agent_id}/observations', tags=['Monitoring'])
Environment = Literal['production', 'staging', 'development']


class EventIn(BaseModel):
    event_id: str = Field(min_length=1, max_length=128)
    version_id: str = Field(min_length=1, max_length=36)
    environment: Environment = 'production'
    outcome: Literal['completed', 'failed', 'escalated', 'tool_error']
    latency_ms: int = Field(ge=0, le=86_400_000)
    tokens: int | None = Field(default=None, ge=0, le=100_000_000)
    message: str = Field(default='', max_length=4000)
    issue: str = Field(default='', max_length=2000)


class EventOut(Out):
    id: str
    version_id: str
    environment: str
    outcome: str
    latency_ms: int
    tokens: int | None
    message: str
    issue: str
    test_id: str | None
    created_at: datetime


class MonitorOut(BaseModel):
    total: int
    completed: int
    failed: int
    escalated: int
    tool_errors: int
    p95_ms: int | None
    tokens: int
    metered: int
    events: list[EventOut]
    retention_days: int


@router.post('', response_model=EventOut, status_code=201)
def ingest(agent_id: str, body: EventIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    agent = get_own_agent(db, user, agent_id)
    # Serialize the idempotency check and hourly count for this agent across API instances.
    db.refresh(agent, with_for_update=True)
    version = db.get(AgentVersion, body.version_id)
    if not version or version.agent_id != agent_id:
        raise HTTPException(404, 'Version not found')
    key = hashlib.sha256((body.environment + ':' + body.event_id).encode()).hexdigest()
    events = db.query(Observation).filter_by(agent_id=agent.id)
    existing = events.filter_by(event_key=key).first()
    if existing:
        return existing
    limit = settings.OBSERVATIONS_PER_HOUR
    if limit and events.filter(Observation.created_at >= now() - timedelta(hours=1)).count() >= limit:
        raise HTTPException(429, 'Hourly observation limit reached for this agent.')
    event = Observation(agent_id=agent_id, event_key=key, version_id=version.id, environment=body.environment,
                        outcome=body.outcome, latency_ms=body.latency_ms, tokens=body.tokens,
                        message=mask(body.message), issue=mask(body.issue))
    db.add(event)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        duplicate = events.filter_by(event_key=key).first()
        if not duplicate:
            raise
        return duplicate
    return event


@router.get('', response_model=MonitorOut)
def monitor(agent_id: str, environment: Environment = 'production', version_id: str | None = None,
            days: int = Query(7, ge=1, le=90), user: User = Depends(current_user), db: Session = Depends(get_db)):
    get_own_agent(db, user, agent_id)
    retention = max(1, settings.OBSERVATION_RETENTION_DAYS)
    query = db.query(Observation).filter(Observation.agent_id == agent_id, Observation.environment == environment,
                                         Observation.created_at >= now() - timedelta(days=min(days, retention)))
    if version_id:
        query = query.filter(Observation.version_id == version_id)
    # Only the latest 50 messages are read. Aggregate counts over the full window in SQL.
    from sqlalchemy import func
    counts = dict(query.with_entities(Observation.outcome, func.count()).group_by(Observation.outcome).all())
    total = sum(counts.values())
    metered, tokens = query.with_entities(func.count(Observation.tokens), func.sum(Observation.tokens)).one()
    sample = (query.with_entities(Observation.latency_ms).order_by(Observation.latency_ms)
              .offset(math.ceil(.95*total)-1).first()) if total else None
    p95 = sample[0] if sample is not None else None
    return MonitorOut(total=total, completed=counts.get('completed', 0), failed=counts.get('failed', 0),
                      escalated=counts.get('escalated', 0), tool_errors=counts.get('tool_error', 0),
                      p95_ms=p95, metered=metered, tokens=tokens or 0, retention_days=retention,
                      events=query.order_by(Observation.created_at.desc()).limit(50).all())


@router.post('/{event_id}/regression', response_model=TestOut, status_code=201)
def promote(agent_id: str, event_id: str, body: TestIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    get_own_agent(db, user, agent_id)
    cutoff = now() - timedelta(days=max(1, settings.OBSERVATION_RETENTION_DAYS))
    event = (db.query(Observation).filter_by(id=event_id, agent_id=agent_id)
             .filter(Observation.created_at >= cutoff).with_for_update().first())
    if not event:
        raise HTTPException(404, 'Observation not found')
    if event.test_id:
        raise HTTPException(409, 'This observation already has a regression test.')
    test = TestCase(agent_id=agent_id, source='imported', title=mask(body.title), category=body.category,
                    user_message=mask(body.user_message), expected_behavior=mask(body.expected_behavior),
                    severity=body.severity, enabled=body.enabled,
                    scenario=body.scenario.model_dump() if body.scenario else {})
    db.add(test)
    db.flush()
    event.test_id = test.id
    db.commit()
    return test
