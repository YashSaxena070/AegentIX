from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.audit import agent_audit
from app.config import settings
from app.connectors import AgentError, check_url
from app.demo_agent import DEMO_NAME, create_demo_agent
from app.db import get_db
from app.deps import current_user, get_own_agent, report_access, report_roles
from app.models import Agent, AgentVersion, Result, Run, TestCase, User
from app.schemas import (
    AgentCreate, AgentDetail, AgentIn, AgentOut, JudgeStats, MonitoringIn, ReleasePolicy, Rule, VersionIn, VersionOut,
)
from app.security import decrypt_json, encrypt_json

router = APIRouter(prefix="/agents", tags=["Agents"])


def version_out(version: AgentVersion, role: str = 'owner') -> VersionOut:
    if role != 'owner':
        return VersionOut(id=version.id, number=version.number, connector=version.connector,
                          created_at=version.created_at, endpoint_url='', system_prompt='', tools=[], notes='')
    out = VersionOut.model_validate(version)
    out.header_names = sorted(decrypt_json(version.headers_encrypted))
    return out


def agents_out(db: Session, agents: list[Agent], roles: dict[str, str] | None = None) -> list[AgentOut]:
    """Adds latest version, test count and latest run to each agent (3 queries total)."""
    ids = [a.id for a in agents]
    test_counts = dict(
        db.query(TestCase.agent_id, func.count()).filter(TestCase.agent_id.in_(ids), TestCase.archived.is_(False))
        .group_by(TestCase.agent_id).all()
    )
    newest = (
        db.query(Run.agent_id, func.max(Run.created_at).label("created_at"))
        .filter(Run.agent_id.in_(ids)).group_by(Run.agent_id).subquery()
    )
    latest_runs = {
        r.agent_id: r
        for r in db.query(Run).join(newest, (Run.agent_id == newest.c.agent_id) & (Run.created_at == newest.c.created_at))
    }

    result = []
    for agent in agents:
        role = (roles or {}).get(agent.id, 'owner')
        run = latest_runs.get(agent.id)
        out = AgentOut(
            id=agent.id, name=agent.name, description=agent.description, created_at=agent.created_at,
            role=role, latest_version=version_out(agent.versions[-1], role) if agent.versions else None,
            test_count=test_counts.get(agent.id, 0),
            latest_score=run.score if run else None,
            latest_run_status=run.status if run else None,
        )
        result.append(out)
    return result


def validate_version(body: VersionIn) -> None:
    if body.connector in ("http", "n8n"):
        try:
            check_url(body.endpoint_url)
        except AgentError as e:
            raise HTTPException(422, str(e))
    if body.connector == "prompt" and not body.system_prompt.strip():
        raise HTTPException(422, "A system prompt is required for prompt-only agents")


def add_version(db: Session, agent: Agent, body: VersionIn) -> AgentVersion:
    validate_version(body)
    previous = agent.versions[-1] if agent.versions else None
    if body.headers is not None:
        headers_encrypted = encrypt_json(body.headers)
    else:
        headers_encrypted = previous.headers_encrypted if previous else ""
    version = AgentVersion(
        agent=agent,
        number=previous.number + 1 if previous else 1,
        connector=body.connector,
        endpoint_url=body.endpoint_url.strip() if body.connector != "prompt" else "",
        headers_encrypted=headers_encrypted,
        system_prompt=body.system_prompt,
        tools=[t.model_dump() for t in body.tools],
        notes=body.notes,
    )
    db.add(version)
    return version


@router.get("", response_model=list[AgentOut])
def list_agents(user: User = Depends(current_user), db: Session = Depends(get_db)):
    roles = report_roles(db, user)
    agents = db.query(Agent).filter((Agent.owner_id == user.id) | Agent.id.in_(roles.keys())).order_by(Agent.created_at.desc()).all()
    return agents_out(db, agents, roles)


@router.post("", response_model=AgentDetail, status_code=201)
def create_agent(body: AgentCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    agent = Agent(owner_id=user.id, name=body.name, description=body.description)
    db.add(agent)
    add_version(db, agent, body.version)
    db.commit()
    return get_agent(agent.id, user, db)


@router.post("/demo", response_model=AgentDetail, status_code=201)
def create_demo(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Adds the built-in demo agent (with v1, v2 and 8 tests) to the user's account."""
    if db.query(Agent).filter_by(owner_id=user.id, name=DEMO_NAME).first():
        raise HTTPException(409, "You already have the demo agent")
    agent = create_demo_agent(db, user)
    return get_agent(agent.id, user, db)


@router.get("/{agent_id}", response_model=AgentDetail)
def get_agent(agent_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    agent, role = report_access(db, user, agent_id)
    summary = agents_out(db, [agent], {agent.id: role})[0]
    return AgentDetail(
        **summary.model_dump(),
        versions=[version_out(v, role) for v in reversed(agent.versions)],
        rules=(agent.rules or []) if role == 'owner' else [],
        release_policy=agent.release_policy,
        schedule_hour=agent.schedule_hour if role == 'owner' else None,
        alert_webhook_url=agent.alert_webhook_url if role == 'owner' else '',
    )


@router.put("/{agent_id}/policy", response_model=AgentDetail)
def set_policy(agent_id: str, body: ReleasePolicy, user: User = Depends(current_user), db: Session = Depends(get_db)):
    agent = get_own_agent(db, user, agent_id)
    agent.release_policy = body.model_dump()
    agent_audit(db, user.id, 'policy.updated', agent.id)
    db.commit()
    return get_agent(agent.id, user, db)


@router.put("/{agent_id}", response_model=AgentDetail)
def update_agent(agent_id: str, body: AgentIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    agent = get_own_agent(db, user, agent_id)
    agent.name = body.name
    agent.description = body.description
    agent_audit(db, user.id, 'agent.updated', agent.id)
    db.commit()
    return get_agent(agent.id, user, db)


@router.delete("/{agent_id}", status_code=204)
def delete_agent(agent_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(get_own_agent(db, user, agent_id))
    agent_audit(db, user.id, 'agent.deleted', agent_id)
    db.commit()


@router.post("/{agent_id}/versions", response_model=VersionOut, status_code=201)
def create_version(agent_id: str, body: VersionIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    agent = get_own_agent(db, user, agent_id)
    version = add_version(db, agent, body)
    agent_audit(db, user.id, 'version.created', agent.id)
    db.commit()
    return version_out(version)


MAX_RULES = 50


@router.put("/{agent_id}/rules", response_model=AgentDetail)
def set_rules(agent_id: str, body: list[Rule], user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Replaces the agent's tool rules. They apply to every run from now on."""
    agent = get_own_agent(db, user, agent_id)
    if len(body) > MAX_RULES:
        raise HTTPException(422, f"An agent can have at most {MAX_RULES} rules")
    agent.rules = [rule.model_dump() for rule in body]
    agent_audit(db, user.id, 'rules.updated', agent.id)
    db.commit()
    return get_agent(agent.id, user, db)


@router.put("/{agent_id}/monitoring", response_model=AgentDetail)
def set_monitoring(agent_id: str, body: MonitoringIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Daily scheduled runs and the alert webhook."""
    agent = get_own_agent(db, user, agent_id)
    url = body.alert_webhook_url.strip()
    if url and settings.is_production and not url.startswith("https://"):
        raise HTTPException(422, "Webhook URL must start with https://")
    if url:
        try:
            check_url(url)
        except AgentError as e:
            raise HTTPException(422, str(e).replace("Agent URL", "Webhook URL"))
    if body.schedule_hour != agent.schedule_hour:
        agent.last_scheduled_on = ""  # a new hour may run today
    agent.schedule_hour = body.schedule_hour
    agent_audit(db, user.id, 'monitoring.updated', agent.id)
    agent.alert_webhook_url = url
    db.commit()
    return get_agent(agent.id, user, db)


@router.get("/{agent_id}/judge-stats", response_model=JudgeStats)
def judge_stats(agent_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """How often people agreed with the judge when they reviewed its verdicts."""
    agent, _ = report_access(db, user, agent_id)
    reviewed = (
        db.query(Result.verdict, Result.human_verdict).join(Run, Run.id == Result.run_id)
        .filter(Run.agent_id == agent.id, Result.human_verdict.is_not(None)).all()
    )
    return JudgeStats(reviewed=len(reviewed), agreed=sum(judge == human for judge, human in reviewed))
