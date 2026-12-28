"""Share an agent's evaluation reports with specific existing accounts."""
from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.audit import audit
from app.db import get_db
from app.deps import current_user, get_own_agent
from app.models import OrgAgent, ReportMember, User
from app.schemas import Out

router = APIRouter(prefix='/agents/{agent_id}/members', tags=['Report access'])


class Grant(BaseModel):
    role: Literal['reviewer', 'viewer']


class Member(Out):
    user_id: str
    role: str
    name: str
    created_at: datetime


@router.get('', response_model=list[Member])
def list_members(agent_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    get_own_agent(db, user, agent_id)
    return db.query(ReportMember.user_id, ReportMember.role, ReportMember.created_at, User.name).join(
        User, ReportMember.user_id == User.id).filter(ReportMember.agent_id == agent_id).order_by(ReportMember.created_at).all()


@router.put('/{account_id}', response_model=Member)
def grant(agent_id: str, account_id: UUID, body: Grant, user: User = Depends(current_user), db: Session = Depends(get_db)):
    agent = get_own_agent(db, user, agent_id)
    db.refresh(agent, with_for_update=True)
    target = db.get(User, str(account_id))
    if not target:
        raise HTTPException(404, 'No account with this ID.')
    if target.id == user.id:
        raise HTTPException(422, 'You already own this agent.')
    member = db.get(ReportMember, (agent.id, target.id))
    if not member:
        member = ReportMember(agent_id=agent.id, user_id=target.id)
        db.add(member)
    member.role = body.role
    link = db.get(OrgAgent, agent.id)
    audit(db, user.id, 'report.granted', target.id, org_id=link.org_id if link else None, role=body.role)
    db.commit()
    return Member(user_id=target.id, name=target.name, role=member.role, created_at=member.created_at)


@router.delete('/{account_id}', status_code=204)
def revoke(agent_id: str, account_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    agent = get_own_agent(db, user, agent_id)
    db.refresh(agent, with_for_update=True)
    member = db.get(ReportMember, (agent.id, str(account_id)))
    if not member:
        raise HTTPException(404, 'Member not found')
    db.delete(member)
    link = db.get(OrgAgent, agent.id)
    audit(db, user.id, 'report.revoked', member.user_id, org_id=link.org_id if link else None, role=member.role)
    db.commit()
