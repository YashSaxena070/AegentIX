"""Shared request dependencies: who is calling, and loading things they own."""

from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Agent, ApiKey, ReportMember, Run, User
from app.security import API_KEY_PREFIX, hash_api_key, read_token


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Accepts either a login token or an API key: `Authorization: Bearer <value>`."""
    header = request.headers.get("Authorization", "")
    value = header.removeprefix("Bearer ").strip()
    if not value:
        raise HTTPException(401, "Not signed in")

    if value.startswith(API_KEY_PREFIX):
        key = db.query(ApiKey).filter_by(key_hash=hash_api_key(value)).first()
        if not key:
            raise HTTPException(401, "Invalid API key")
        key.last_used_at = datetime.now(timezone.utc)
        db.commit()
        user_id = key.user_id
    else:
        user_id = read_token(value)

    user = db.get(User, user_id) if user_id else None
    if not user:
        raise HTTPException(401, "Session expired, please sign in again")
    return user


def get_own_agent(db: Session, user: User, agent_id: str) -> Agent:
    agent = db.get(Agent, agent_id)
    if not agent or agent.owner_id != user.id:
        raise HTTPException(404, "Agent not found")
    return agent


def get_own_run(db: Session, user: User, run_id: str) -> Run:
    run = db.get(Run, run_id)
    if not run:
        raise HTTPException(404, "Run not found")
    get_own_agent(db, user, run.agent_id)
    return run


def report_access(db: Session, user: User, agent_id: str) -> tuple[Agent, str]:
    """Explicitly opt read-only report endpoints into sharing. All other APIs remain owner-only."""
    agent = db.get(Agent, agent_id)
    if agent and agent.owner_id == user.id:
        return agent, 'owner'
    member = db.get(ReportMember, (agent_id, user.id)) if agent else None
    if not member or member.role not in ('viewer', 'reviewer'):
        raise HTTPException(404, 'Agent not found')
    return agent, member.role


def report_run(db: Session, user: User, run_id: str) -> tuple[Run, str]:
    run = db.get(Run, run_id)
    if not run:
        raise HTTPException(404, 'Run not found')
    _, role = report_access(db, user, run.agent_id)
    return run, role
