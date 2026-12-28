"""Only event names, IDs, roles and UTC times belong in the audit trail."""
from datetime import datetime

from sqlalchemy.orm import Session

from app.models import AuditEvent, OrgAgent
from app.schemas import Out


class AuditOut(Out):
    id: str
    actor_id: str
    action: str
    target_id: str | None
    role: str | None
    created_at: datetime


def audit(db: Session, actor_id: str, action: str, target_id: str | None = None, *,
          org_id: str | None = None, role: str | None = None) -> None:
    db.add(AuditEvent(actor_id=actor_id, action=action, target_id=target_id, org_id=org_id, role=role))


def agent_audit(db: Session, actor_id: str, action: str, agent_id: str, *, role: str | None = None) -> None:
    association = db.get(OrgAgent, agent_id)
    audit(db, actor_id, action, agent_id, org_id=association.org_id if association else None, role=role)
