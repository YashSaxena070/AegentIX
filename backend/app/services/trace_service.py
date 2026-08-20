from typing import Optional
from sqlalchemy.orm import Session
from app.db.models.trace import ExecutionTrace


class TraceService:
    @staticmethod
    def get_traces_for_execution(db: Session, execution_id: str) -> list[ExecutionTrace]:
        return (
            db.query(ExecutionTrace)
            .filter(ExecutionTrace.execution_id == execution_id)
            .order_by(ExecutionTrace.step_number.asc())
            .all()
        )
