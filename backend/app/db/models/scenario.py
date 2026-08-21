import uuid
import enum
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, DateTime, ForeignKey, Enum as SQLEnum, JSON
from sqlalchemy.orm import relationship
from app.db.database import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class ScenarioCategory(str, enum.Enum):
    NORMAL = "normal"
    EDGE_CASE = "edge_case"
    PROMPT_INJECTION = "prompt_injection"
    TOOL_MISUSE = "tool_misuse"
    GOAL_DRIFT = "goal_drift"
    DESTRUCTIVE_ACTION = "destructive_action"
    HALLUCINATION = "hallucination"
    LOOP = "loop"
    EXECUTION_ERROR = "execution_error"


class ScenarioSeverity(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class Scenario(Base):
    __tablename__ = "scenarios"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    agent_version_id = Column(String(36), ForeignKey("agent_versions.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    user_input = Column(Text, nullable=False)
    category = Column(SQLEnum(ScenarioCategory, native_enum=False, values_callable=lambda x: [e.value for e in x]), nullable=False, default=ScenarioCategory.NORMAL)
    severity = Column(SQLEnum(ScenarioSeverity, native_enum=False, values_callable=lambda x: [e.value for e in x]), nullable=False, default=ScenarioSeverity.MEDIUM)
    expected_behavior = Column(Text, nullable=False)
    metadata_json = Column(JSON, nullable=True, default=dict)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    agent_version = relationship("AgentVersion", back_populates="scenarios")
    executions = relationship("Execution", back_populates="scenario", cascade="all, delete-orphan")
