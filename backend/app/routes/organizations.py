"""Organization grants apply to every explicitly attached agent's reports."""
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, StringConstraints
from typing_extensions import Annotated
from sqlalchemy.orm import Session

from app.audit import AuditOut, audit
from app.db import get_db
from app.deps import browser_user, get_own_agent
from app.models import Agent, AuditEvent, Organization, OrgAgent, OrgMember, User

router = APIRouter(prefix='/organizations', tags=['Organizations'])


class CreateOrganization(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class Grant(BaseModel):
    role: Literal['admin', 'reviewer', 'viewer']


def access(db: Session, org_id: UUID, user: User, *, owner_only=False, write=False) -> Organization:
    query = db.query(Organization).filter_by(id=str(org_id))
    org = (query.with_for_update() if write else query).first()
    membership = db.get(OrgMember, (str(org_id), user.id)) if org else None
    if not membership:
        raise HTTPException(404, 'Organization not found.')
    if org.owner_id != user.id and (owner_only or membership.role != 'admin'):
        raise HTTPException(403, 'You do not have permission to manage this organization.')
    return org


@router.get('')
def organizations(user: User = Depends(browser_user), db: Session = Depends(get_db)):
    rows = db.query(Organization, OrgMember.role).join(OrgMember).filter(OrgMember.user_id == user.id).order_by(
        Organization.created_at)
    return [{'id': org.id, 'name': org.name, 'role': role} for org, role in rows]


@router.post('', status_code=201)
def create(body: CreateOrganization, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    org = Organization(owner_id=user.id, name=body.name)
    db.add(org)
    db.flush()
    db.add(OrgMember(org_id=org.id, user_id=user.id, role='owner'))
    audit(db, user.id, 'organization.created', org.id, org_id=org.id)
    db.commit()
    return {'id': org.id, 'name': org.name, 'role': 'owner'}


@router.get('/{org_id}')
def details(org_id: UUID, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    org = access(db, org_id, user)
    members = db.query(User.id, User.name, OrgMember.role).join(OrgMember).filter(OrgMember.org_id == org.id)
    agents = db.query(Agent.id, Agent.name).join(OrgAgent).filter(OrgAgent.org_id == org.id)
    return {'members': [{'id': m.id, 'name': m.name, 'role': m.role} for m in members.order_by(User.name)],
            'agents': [{'id': a.id, 'name': a.name} for a in agents.order_by(Agent.name)]}


def check_grant(org: Organization, user: User, target: str, current: OrgMember | None, role: str | None):
    if org.owner_id == target:
        raise HTTPException(403, 'The owner role cannot be changed.')
    if org.owner_id != user.id and (role == 'admin' or (current and current.role == 'admin')):
        raise HTTPException(403, 'Only the owner can manage administrators.')


@router.put('/{org_id}/members/{user_id}', status_code=204)
def grant(org_id: UUID, user_id: UUID, body: Grant, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    org = access(db, org_id, user, write=True)
    target = str(user_id)
    member = db.get(OrgMember, (org.id, target))
    check_grant(org, user, target, member, body.role)
    if not db.get(User, target):
        raise HTTPException(404, 'No account with this ID.')
    if member is None:
        member = OrgMember(org_id=org.id, user_id=target)
        db.add(member)
    member.role = body.role
    audit(db, user.id, 'member.granted', target, org_id=org.id, role=body.role)
    db.commit()


@router.delete('/{org_id}/members/{user_id}', status_code=204)
def revoke(org_id: UUID, user_id: UUID, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    org = access(db, org_id, user, write=True)
    member = db.get(OrgMember, (org.id, str(user_id)))
    check_grant(org, user, str(user_id), member, None)
    if not member:
        raise HTTPException(404, 'Member not found.')
    audit(db, user.id, 'member.revoked', member.user_id, org_id=org.id, role=member.role)
    db.delete(member)
    db.commit()


@router.put('/{org_id}/agents/{agent_id}', status_code=204)
def attach(org_id: UUID, agent_id: UUID, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    org = access(db, org_id, user, owner_only=True, write=True)
    agent = get_own_agent(db, user, str(agent_id))
    db.refresh(agent, with_for_update=True)
    if db.get(OrgAgent, agent.id):
        raise HTTPException(409, 'Remove this agent from its current organization first.')
    db.add(OrgAgent(org_id=org.id, agent_id=agent.id))
    audit(db, user.id, 'agent.attached', agent.id, org_id=org.id)
    db.commit()


@router.delete('/{org_id}/agents/{agent_id}', status_code=204)
def detach(org_id: UUID, agent_id: UUID, user: User = Depends(browser_user), db: Session = Depends(get_db)):
    org = access(db, org_id, user, owner_only=True, write=True)
    if not db.query(OrgAgent).filter_by(org_id=org.id, agent_id=str(agent_id)).delete():
        raise HTTPException(404, 'Agent not found in this organization.')
    audit(db, user.id, 'agent.detached', str(agent_id), org_id=org.id)
    db.commit()


@router.get('/{org_id}/audit', response_model=list[AuditOut])
def history(org_id: UUID, offset: int = Query(0, ge=0), user: User = Depends(browser_user), db: Session = Depends(get_db)):
    org = access(db, org_id, user)
    return db.query(AuditEvent).filter_by(org_id=org.id).order_by(
        AuditEvent.created_at.desc(), AuditEvent.id).offset(offset).limit(100).all()
