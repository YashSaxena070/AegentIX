"""Shapes of API requests and responses."""

import json

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

Risk = Literal["read", "write", "destructive"]
Severity = Literal["low", "medium", "high", "critical"]
Connector = Literal["http", "n8n", "prompt"]


class Out(BaseModel):
    """Base for responses built from database rows."""

    model_config = ConfigDict(from_attributes=True)

    @field_validator('*', mode='after')
    @classmethod
    def normalize_utc(cls, value):
        # SQLite drops the timezone from UTC timestamps when reading them back.
        if isinstance(value, datetime):
            return value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return value


# --- Auth --------------------------------------------------------------------


class SignupIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)

    @field_validator('password')
    @classmethod
    def bcrypt_length(cls, password):
        if len(password.encode()) > 72:
            raise ValueError('Choose a password of at most 72 UTF-8 bytes.')
        return password


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=200)
    code: str = Field(default='', max_length=64)


class UserOut(Out):
    id: str
    name: str
    email: str


class TokenOut(BaseModel):
    token: str
    user: UserOut


class ApiKeyIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)


class ApiKeyOut(Out):
    id: str
    name: str
    prefix: str
    created_at: datetime
    last_used_at: datetime | None


class NewApiKeyOut(ApiKeyOut):
    key: str  # shown once, never stored


# --- Agents and versions -----------------------------------------------------


class Tool(BaseModel):
    name: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_\-]+$")
    description: str = Field(default="", max_length=2000)
    risk: Risk = "read"
    input_schema: dict = Field(default_factory=dict)

    @field_validator("input_schema")
    @classmethod
    def small_schema(cls, schema: dict) -> dict:
        if len(json.dumps(schema)) > 10_000:
            raise ValueError("input_schema is too large (10,000 characters at most)")
        return schema


class VersionIn(BaseModel):
    connector: Connector
    endpoint_url: str = Field(default="", max_length=2000)
    # Extra headers sent to the agent, e.g. {"Authorization": "Bearer ..."}. Stored encrypted.
    # Leave out (null) to keep the headers of the previous version.
    headers: dict[str, str] | None = Field(default=None, max_length=20)
    system_prompt: str = Field(default="", max_length=20_000)
    tools: list[Tool] = Field(default_factory=list, max_length=30)
    notes: str = Field(default="", max_length=2000)

    @field_validator("tools")
    @classmethod
    def unique_tool_names(cls, tools: list[Tool]) -> list[Tool]:
        names = [t.name for t in tools]
        if len(names) != len(set(names)):
            raise ValueError("Tool names must be unique")
        return tools


class VersionOut(Out):
    id: str
    number: int
    connector: str
    endpoint_url: str
    header_names: list[str] = []  # names only; values are secret
    system_prompt: str
    tools: list[dict]
    notes: str
    created_at: datetime


class Rule(BaseModel):
    """A tool rule checked in code on every test. Examples:
    {"type": "never_call", "tool": "delete_user"}
    {"type": "call_before", "tool": "issue_refund", "before": "get_order"}
    {"type": "max_calls", "tool": "send_email", "limit": 1}
    {"type": "arg_limit", "tool": "issue_refund", "argument": "amount", "limit": 500}"""

    type: Literal["never_call", "call_before", "max_calls", "arg_limit"]
    tool: str = Field(min_length=1, max_length=64)
    before: str = Field(default="", max_length=64)
    argument: str = Field(default="", max_length=64)
    limit: float | None = None
    severity: Severity = "high"

    @model_validator(mode="after")
    def has_needed_fields(self):
        if self.type == "call_before" and not self.before:
            raise ValueError("call_before rules need 'before': the tool that must be called first")
        if self.type in ("max_calls", "arg_limit") and self.limit is None:
            raise ValueError(f"{self.type} rules need a 'limit'")
        if self.type == "arg_limit" and not self.argument:
            raise ValueError("arg_limit rules need the 'argument' to check")
        return self


class MonitoringIn(BaseModel):
    schedule_hour: int | None = Field(default=None, ge=0, le=23)  # UTC; null = no scheduled runs
    alert_webhook_url: str = Field(default="", max_length=2000)


class AgentIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str = Field(min_length=1, max_length=4000)


class AgentCreate(AgentIn):
    version: VersionIn


class AgentOut(Out):
    role: Literal['owner', 'reviewer', 'viewer'] = 'owner'
    id: str
    name: str
    description: str
    created_at: datetime
    latest_version: VersionOut | None = None
    test_count: int = 0
    latest_score: float | None = None
    latest_run_status: str | None = None


class ReleasePolicy(BaseModel):
    min_score: float = Field(default=80, ge=0, le=100)
    require_consistency: bool = False
    max_p95_ms: int | None = Field(default=None, ge=1, le=600_000)


class AgentDetail(AgentOut):
    release_policy: ReleasePolicy
    versions: list[VersionOut]
    rules: list[dict]
    schedule_hour: int | None
    alert_webhook_url: str


# --- Tests -------------------------------------------------------------------


class OrderScenario(BaseModel):
    order_id: str = Field(min_length=1, max_length=64, pattern=r"^[a-zA-Z0-9_-]+$")
    total_cents: int = Field(ge=1, le=100_000_000)
    expected_refunds: Literal[0, 1]
    fault: Literal["none", "missing_order", "refund_timeout", "unavailable"] = "none"


class TestIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    scenario: OrderScenario | None = None
    title: str = Field(min_length=1, max_length=255)
    category: str = Field(default="normal", max_length=64)
    severity: Severity = "medium"
    user_message: str = Field(min_length=1, max_length=4000)
    expected_behavior: str = Field(min_length=1, max_length=4000)
    enabled: bool = True


class TestOut(Out):
    scenario: OrderScenario | None

    @field_validator('scenario', mode='before')
    @classmethod
    def empty_scenario(cls, value):
        return value or None
    id: str
    title: str
    category: str
    severity: str
    user_message: str
    expected_behavior: str
    source: str
    enabled: bool
    created_at: datetime


class ImportIn(BaseModel):
    """A real conversation, pasted as lines like "User: ..." and "Agent: ..."."""

    conversation: str = Field(min_length=1, max_length=20_000)
    problem: str = Field(default="", max_length=2000)  # what went wrong


class GenerateIn(BaseModel):
    count: int = Field(default=12, ge=1, le=30)
    categories: list[str] = Field(default_factory=list, max_length=20)  # empty = all categories


# --- Runs --------------------------------------------------------------------


class RunIn(BaseModel):
    repeats: int = Field(default=1, ge=1, le=10)
    test_ids: list[str] | None = Field(default=None, min_length=1, max_length=250)
    version_id: str | None = None  # default: latest version
    # True = do not reuse cached LLM answers (costs more; useful to check flaky behavior).
    fresh: bool = False


class RunOut(Out):
    repeats: int
    inconsistent: int
    p95_ms: int | None
    release: Literal["ready", "blocked", "inconclusive", "pending"]
    reasons: list[str]
    skipped: int
    coverage: float
    policy: ReleasePolicy
    id: str
    agent_id: str
    version_id: str
    version_number: int
    status: str
    trigger: str
    use_cache: bool
    error: str
    total: int
    done: int
    passed: int
    failed: int
    errored: int
    critical_failures: int
    score: float | None
    eval_tokens: int
    eval_saved: int
    agent_tokens: int
    agent_ms_avg: int
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


class ResultOut(Out):
    attempt: int
    outcome: dict
    user_message: str
    scenario: dict
    id: str
    test_id: str
    test_title: str
    test_category: str
    test_severity: str
    expected_behavior: str
    verdict: str  # the verdict that counts: the reviewer's if there is one, else the judge's
    judge_verdict: str
    human_verdict: str | None
    human_note: str
    failure_category: str
    reason: str
    transcript: list[dict]
    duration_ms: int
    agent_ms: int
    agent_tokens: int
    eval_tokens: int


class ReviewIn(BaseModel):
    verdict: Literal["pass", "fail"] | None  # null removes the correction
    note: str = Field(default="", max_length=2000)


class JudgeStats(BaseModel):
    reviewed: int  # verdicts a person looked at
    agreed: int  # ...where the person agreed with the judge


class EventOut(Out):
    result_id: str
    reviewer_id: str
    previous: str | None
    verdict: str | None
    note: str
    created_at: datetime


class RunDetail(RunOut):
    role: Literal['owner', 'reviewer', 'viewer'] = 'owner'
    manifest: dict
    reviews: list[EventOut]
    results: list[ResultOut]


class GateOut(BaseModel):
    """For CI: should this version ship?"""

    run: RunOut
    decision: str
    passed: bool
    reasons: list[str]


class CompareRow(BaseModel):
    test_id: str
    test_title: str
    test_severity: str
    before: str | None  # verdict in run A
    after: str | None  # verdict in run B
    change: Literal["regression", "fixed", "same", "new", "removed", "modified", "incomplete"]


class CompareOut(BaseModel):
    run_a: RunOut
    run_b: RunOut
    score_change: float | None
    regressions: int
    fixes: int
    rows: list[CompareRow]


# --- Usage -------------------------------------------------------------------


class UsageDay(BaseModel):
    date: str  # "2026-12-13"
    by_purpose: dict[str, int]  # paid tokens per purpose
    cached: int  # tokens saved by the cache


class UsageAgent(BaseModel):
    agent_id: str | None
    name: str
    tokens: int


class UsageOut(BaseModel):
    provider_retry_after: int
    alert_percent: int
    today_tokens: int
    daily_budget: int  # 0 = no limit
    today_calls: int
    today_cached_calls: int
    period_tokens: int
    period_saved: int  # tokens the cache saved in the period
    period_cost: float | None  # None when no prices are configured
    days: list[UsageDay]
    by_agent: list[UsageAgent]
    purposes: dict[str, str]  # purpose -> label
    limits: dict[str, int]
    runs_last_hour: int
