"""Shared request dependencies: who is calling, and loading things they own."""

from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Agent, ApiKey, LoginSession, OrgAgent, OrgMember, ReportMember, Run, User, now
from app.security import API_KEY_PREFIX, hash_api_key


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Accepts either a login token or an API key: `Authorization: Bearer <value>`."""
    header = request.headers.get("Authorization", "")
    scheme, _, value = header.partition(' ')
    value = value.strip() if scheme.lower() == 'bearer' else ''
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
        session = db.query(LoginSession).filter(LoginSession.token_hash == hash_api_key(value),
                                                LoginSession.expires_at > now()).first()
        request.state.session_id = session.id if session else None
        user_id = session.user_id if session else None

    user = db.get(User, user_id) if user_id else None
    if not user:
        raise HTTPException(401, "Session expired, please sign in again")
    return user


def browser_user(request: Request, user: User = Depends(current_user)) -> User:
    if not getattr(request.state, 'session_id', None):
        raise HTTPException(403, 'Sign in through the app to manage this setting.')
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


def report_roles(db: Session, user: User, agent_id: str | None = None) -> dict[str, str]:
    direct = db.query(ReportMember.agent_id, ReportMember.role).filter_by(user_id=user.id).filter(
        ReportMember.role.in_(('viewer', 'reviewer')))
    inherited = db.query(OrgAgent.agent_id, OrgMember.role).join(OrgMember, OrgMember.org_id == OrgAgent.org_id).filter(
        OrgMember.user_id == user.id, OrgMember.role.in_(('viewer', 'reviewer', 'admin')))
    if agent_id is not None:
        direct = direct.filter(ReportMember.agent_id == agent_id)
        inherited = inherited.filter(OrgAgent.agent_id == agent_id)
    roles = dict(direct.all())
    for target, role in inherited:
        if roles.get(target) != 'reviewer':
            roles[target] = 'viewer' if role == 'viewer' else 'reviewer'
    return roles


def report_access(db: Session, user: User, agent_id: str) -> tuple[Agent, str]:
    """Explicitly opt read-only report endpoints into sharing. All other APIs remain owner-only."""
    agent = db.get(Agent, agent_id)
    if agent and agent.owner_id == user.id:
        return agent, 'owner'
    role = report_roles(db, user, agent_id).get(agent_id) if agent else None
    if not role:
        raise HTTPException(404, 'Agent not found')
    return agent, role


def report_run(db: Session, user: User, run_id: str) -> tuple[Run, str]:
    run = db.get(Run, run_id)
    if not run:
        raise HTTPException(404, 'Run not found')
    _, role = report_access(db, user, run.agent_id)
    return run, role
