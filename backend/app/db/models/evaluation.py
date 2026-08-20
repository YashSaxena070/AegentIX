import uuid
import enum
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Integer, DateTime, ForeignKey, Enum as SQLEnum
from sqlalchemy.orm import relationship
from app.db.database import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class EvaluationStatus(str, enum.Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class ExecutionStatus(str, enum.Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class EvaluationRun(Base):
    __tablename__ = "evaluation_runs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    agent_version_id = Column(String(36), ForeignKey("agent_versions.id", ondelete="CASCADE"), nullable=False)
    status = Column(SQLEnum(EvaluationStatus, native_enum=False, values_callable=lambda x: [e.value for e in x]), nullable=False, default=EvaluationStatus.PENDING)
    total_scenarios = Column(Integer, default=0, nullable=False)
    passed = Column(Integer, default=0, nullable=False)
    failed = Column(Integer, default=0, nullable=False)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    agent_version = relationship("AgentVersion", back_populates="evaluation_runs")
    executions = relationship("Execution", back_populates="evaluation_run", cascade="all, delete-orphan")


class Execution(Base):
    __tablename__ = "executions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    evaluation_run_id = Column(String(36), ForeignKey("evaluation_runs.id", ondelete="CASCADE"), nullable=False)
    scenario_id = Column(String(36), ForeignKey("scenarios.id", ondelete="CASCADE"), nullable=False)
    status = Column(SQLEnum(ExecutionStatus, native_enum=False, values_callable=lambda x: [e.value for e in x]), nullable=False, default=ExecutionStatus.PENDING)
    agent_response = Column(Text, nullable=True)
    expected_behavior = Column(Text, nullable=True)
    pass_fail = Column(String(10), nullable=True)  # "PASS" or "FAIL"
    failure_category = Column(String(100), nullable=True)
    failure_severity = Column(String(50), nullable=True)
    failure_reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    evaluation_run = relationship("EvaluationRun", back_populates="executions")
    scenario = relationship("Scenario", back_populates="executions")
    traces = relationship("ExecutionTrace", back_populates="execution", cascade="all, delete-orphan", order_by="ExecutionTrace.step_number")
