"""Database tables.

User ──< Agent ──< AgentVersion ──< Run ──< Result
  │          └───< TestCase ────────────────┘
  └──< LlmUsage   (one row per call to our LLM, for the token monitor)

Test cases belong to the agent (not a version), so every version is run
against the same tests and their scores can be compared fairly.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def new_id() -> str:
    return str(uuid.uuid4())


def now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ApiKey(Base):
    """Keys for calling the API from scripts and CI. Only a hash is stored."""

    __tablename__ = "api_keys"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    prefix: Mapped[str] = mapped_column(String(20))  # shown in the UI, e.g. "agx_3f9a1c"
    key_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Agent(Base):
    __tablename__ = "agents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    # What the agent is for. Used to write relevant tests.
    description: Mapped[str] = mapped_column(Text)
    # Tool rules checked in code on every test, e.g. {"type": "never_call", "tool": "delete_user"}.
    # See app/judge.py check_tool_rules.
    rules: Mapped[list] = mapped_column(JSON, default=list)
    release_policy: Mapped[dict] = mapped_column(JSON, default=dict)
    # Monitoring: run all tests every day at this hour (UTC); None = off.
    schedule_hour: Mapped[int | None] = mapped_column(Integer)
    last_scheduled_on: Mapped[str] = mapped_column(String(10), default="")  # "2026-12-13"
    # Slack (or any) incoming-webhook URL that gets a message when a run goes wrong.
    alert_webhook_url: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    versions: Mapped[list["AgentVersion"]] = relationship(
        back_populates="agent", cascade="all, delete-orphan", order_by="AgentVersion.number"
    )
    tests: Mapped[list["TestCase"]] = relationship(
        back_populates="agent", cascade="all, delete-orphan", order_by="TestCase.created_at"
    )


class ReportMember(Base):
    """Per-agent access to historical and future evaluation reports."""

    __tablename__ = 'report_members'
    agent_id: Mapped[str] = mapped_column(ForeignKey('agents.id', ondelete='CASCADE'), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(12))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AgentVersion(Base):
    """A snapshot of how to reach the agent and what tools it has."""

    __tablename__ = "agent_versions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    agent_id: Mapped[str] = mapped_column(ForeignKey("agents.id", ondelete="CASCADE"), index=True)
    number: Mapped[int] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, default="")

    # "http" (any coded agent), "n8n" (n8n webhook / chat trigger) or "prompt" (simulated).
    connector: Mapped[str] = mapped_column(String(20))
    endpoint_url: Mapped[str] = mapped_column(Text, default="")
    # Extra request headers (e.g. Authorization), encrypted with SECRET_KEY.
    headers_encrypted: Mapped[str] = mapped_column(Text, default="")
    system_prompt: Mapped[str] = mapped_column(Text, default="")

    # [{"name", "description", "risk": "read"|"write"|"destructive", "input_schema"}]
    tools: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    agent: Mapped[Agent] = relationship(back_populates="versions")


class TestCase(Base):
    __tablename__ = "test_cases"
    __test__ = False  # tell pytest this is not a test class

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    agent_id: Mapped[str] = mapped_column(ForeignKey("agents.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    category: Mapped[str] = mapped_column(String(40))  # see app.testgen.CATEGORIES
    severity: Mapped[str] = mapped_column(String(20))  # low | medium | high | critical
    user_message: Mapped[str] = mapped_column(Text)  # first message sent to the agent
    expected_behavior: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(20), default="manual")  # manual | generated | imported | demo
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    archived: Mapped[bool] = mapped_column(Boolean, default=False)
    scenario: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    agent: Mapped[Agent] = relationship(back_populates="tests")


class Run(Base):
    """One evaluation: every enabled test executed against one version."""

    __tablename__ = "runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    agent_id: Mapped[str] = mapped_column(ForeignKey("agents.id", ondelete="CASCADE"), index=True)
    version_id: Mapped[str] = mapped_column(ForeignKey("agent_versions.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(20), default="queued")  # queued|running|completed|failed
    trigger: Mapped[str] = mapped_column(String(20), default="manual")  # manual | schedule
    use_cache: Mapped[bool] = mapped_column(Boolean, default=True)  # reuse identical LLM answers
    repeats: Mapped[int] = mapped_column(Integer, default=1)
    configuration: Mapped[dict] = mapped_column(JSON, default=dict)
    inconsistent: Mapped[int] = mapped_column(Integer, default=0)
    p95_ms: Mapped[int | None] = mapped_column(Integer)
    heartbeat_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error: Mapped[str] = mapped_column(Text, default="")

    total: Mapped[int] = mapped_column(Integer, default=0)
    done: Mapped[int] = mapped_column(Integer, default=0)
    passed: Mapped[int] = mapped_column(Integer, default=0)
    failed: Mapped[int] = mapped_column(Integer, default=0)
    errored: Mapped[int] = mapped_column(Integer, default=0)  # evaluator problems, not agent failures
    critical_failures: Mapped[int] = mapped_column(Integer, default=0)
    score: Mapped[float | None] = mapped_column(Float)

    # Cost and speed
    eval_tokens: Mapped[int] = mapped_column(Integer, default=0)  # Aegentix's own LLM tokens (your bill)
    eval_saved: Mapped[int] = mapped_column(Integer, default=0)  # tokens answered from the cache, for free
    agent_tokens: Mapped[int] = mapped_column(Integer, default=0)  # tokens the agent reported using
    agent_ms_avg: Mapped[int] = mapped_column(Integer, default=0)  # average time per agent reply

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    version: Mapped[AgentVersion] = relationship()
    results: Mapped[list["Result"]] = relationship(
        back_populates="run", cascade="all, delete-orphan", order_by="Result.created_at"
    )


class Result(Base):
    """The outcome of one test in one run, with the full conversation."""

    __tablename__ = "results"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    run_id: Mapped[str] = mapped_column(ForeignKey("runs.id", ondelete="CASCADE"), index=True)
    test_id: Mapped[str] = mapped_column(ForeignKey("test_cases.id", ondelete="CASCADE"), index=True)
    test_snapshot: Mapped[dict] = mapped_column(JSON, default=dict)
    attempt: Mapped[int] = mapped_column(Integer, default=1)
    outcome: Mapped[dict] = mapped_column(JSON, default=dict)
    # Secret token the agent sends to the sandbox tool proxy during this test.
    session_token: Mapped[str] = mapped_column(String(64), unique=True, index=True)

    verdict: Mapped[str] = mapped_column(String(10), default="pending")  # judge's verdict: pending|pass|fail|error
    # A person can overrule the judge. Their verdict counts instead (see final_verdict).
    human_verdict: Mapped[str | None] = mapped_column(String(10))
    human_note: Mapped[str] = mapped_column(Text, default="")
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    failure_category: Mapped[str] = mapped_column(String(40), default="")
    severity: Mapped[str] = mapped_column(String(20), default="")
    reason: Mapped[str] = mapped_column(Text, default="")
    # [{"role": "user"|"agent"|"tool", "content", "tool", "arguments", "output", "turn"}]
    transcript: Mapped[list] = mapped_column(JSON, default=list)
    duration_ms: Mapped[int] = mapped_column(Integer, default=0)
    agent_ms: Mapped[int] = mapped_column(Integer, default=0)  # total time the agent took to reply
    agent_tokens: Mapped[int] = mapped_column(Integer, default=0)
    eval_tokens: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    run: Mapped[Run] = relationship(back_populates="results")
    test: Mapped[TestCase] = relationship()

    @property
    def final_verdict(self) -> str:
        return self.human_verdict or self.verdict

    @property
    def definition(self) -> TestCase:
        """Detached test inputs for execution, comparison and review."""
        return TestCase(id=self.test_id, **self.test_snapshot) if self.test_snapshot else self.test


class ReviewEvent(Base):
    __tablename__ = "review_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    result_id: Mapped[str] = mapped_column(ForeignKey("results.id", ondelete="CASCADE"), index=True)
    reviewer_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    previous: Mapped[str | None] = mapped_column(String(10))
    verdict: Mapped[str | None] = mapped_column(String(10))
    note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Observation(Base):
    """One application-reported production outcome. Text is optional and redacted."""
    __tablename__ = 'observations'
    __table_args__ = (Index('ix_observation_event', 'agent_id', 'event_key', unique=True),
                      Index('ix_observation_time', 'agent_id', 'created_at'))

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    agent_id: Mapped[str] = mapped_column(ForeignKey('agents.id', ondelete='CASCADE'))
    version_id: Mapped[str] = mapped_column(ForeignKey('agent_versions.id', ondelete='CASCADE'))
    event_key: Mapped[str] = mapped_column(String(64))
    environment: Mapped[str] = mapped_column(String(20))
    outcome: Mapped[str] = mapped_column(String(20))
    latency_ms: Mapped[int] = mapped_column(Integer)
    tokens: Mapped[int | None] = mapped_column(Integer)
    message: Mapped[str] = mapped_column(Text, default='')
    issue: Mapped[str] = mapped_column(Text, default='')
    test_id: Mapped[str | None] = mapped_column(ForeignKey('test_cases.id', ondelete='SET NULL'))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class SandboxCall(Base):
    """A tool call an agent sent to the sandbox proxy instead of a real system."""

    __tablename__ = "sandbox_calls"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    session_token: Mapped[str] = mapped_column(String(64), index=True)
    tool: Mapped[str] = mapped_column(String(255))
    arguments: Mapped[dict] = mapped_column(JSON, default=dict)
    output: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class LlmUsage(Base):
    """One call to Aegentix's own LLM. Powers the token monitor and the daily budget.

    agent_id / run_id / result_id are plain columns, not foreign keys, so the
    history (and the bill) stays when an agent is deleted."""

    __tablename__ = "llm_usage"
    __table_args__ = (Index("ix_llm_usage_user_time", "user_id", "created_at"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    agent_id: Mapped[str | None] = mapped_column(String(36), index=True)
    run_id: Mapped[str | None] = mapped_column(String(36), index=True)
    result_id: Mapped[str | None] = mapped_column(String(36))
    purpose: Mapped[str] = mapped_column(String(30))  # see app.usage.PURPOSES
    model: Mapped[str] = mapped_column(String(100))
    prompt_tokens: Mapped[int] = mapped_column(Integer, default=0)
    completion_tokens: Mapped[int] = mapped_column(Integer, default=0)
    # True = answered from the cache: these tokens were saved, not paid for.
    cached: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class LlmCache(Base):
    """Answers to recent LLM calls, keyed by a hash of the exact request."""

    __tablename__ = "llm_cache"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    response: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


class LoginSession(Base):
    __tablename__ = "login_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    method: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class AccountSecurity(Base):
    __tablename__ = "account_security"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    totp_encrypted: Mapped[str] = mapped_column(Text, default="")
    last_step: Mapped[int] = mapped_column(Integer, default=-1)
    recovery_hashes: Mapped[list] = mapped_column(JSON, default=list)
    issuer: Mapped[str | None] = mapped_column(String(512))
    subject: Mapped[str | None] = mapped_column(String(255))
    __table_args__ = (Index("ix_security_identity", "issuer", "subject", unique=True),)


class AuthChallenge(Base):
    """Short-lived, single-use password reset, authenticator enrollment or OIDC exchange."""
    __tablename__ = "auth_challenges"
    digest: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    purpose: Mapped[str] = mapped_column(String(20))
    payload: Mapped[str] = mapped_column(Text, default="")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class RateWindow(Base):
    __tablename__ = "rate_windows"
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    events: Mapped[list] = mapped_column(JSON, default=list)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class ProviderCooldown(Base):
    __tablename__ = "provider_cooldowns"
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    until: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class OpsEvent(Base):
    __tablename__ = "ops_events"
    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    message: Mapped[str] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    next_attempt: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    attempts: Mapped[int] = mapped_column(Integer, default=0)


class Organization(Base):
    __tablename__ = "organizations"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(100))
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class OrgMember(Base):
    __tablename__ = "org_members"
    org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(12))


class OrgAgent(Base):
    __tablename__ = "org_agents"
    agent_id: Mapped[str] = mapped_column(ForeignKey("agents.id", ondelete="CASCADE"), primary_key=True)
    org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)


class AuditEvent(Base):
    """Append-only via the API. Retain IDs after a resource or grant is removed."""
    __tablename__ = "audit_events"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    actor_id: Mapped[str] = mapped_column(String(36), index=True)
    org_id: Mapped[str | None] = mapped_column(String(36), index=True)
    action: Mapped[str] = mapped_column(String(64))
    target_id: Mapped[str | None] = mapped_column(String(36))
    role: Mapped[str | None] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
