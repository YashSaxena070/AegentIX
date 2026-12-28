"""Test setup: a throwaway SQLite database and a fake LLM, so tests are fast,
free and need no network."""

import os
import tempfile
from urllib.parse import urlsplit

# Set TEST_DATABASE_URL to run the tests against Postgres instead of SQLite.
_db_file = os.path.join(tempfile.mkdtemp(), "test.db")
if os.environ.get('TEST_DATABASE_URL'):
    # This suite replaces the schema before every test. Require an explicitly named local test DB.
    target = urlsplit(os.environ['TEST_DATABASE_URL'])
    if (target.scheme.startswith('postgres') and
            (target.hostname not in {'localhost', '127.0.0.1', '::1'} or not target.path.endswith('_tests') or target.query)):
        raise RuntimeError('TEST_DATABASE_URL must be a disposable local database ending in _tests.')
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", f"sqlite:///{_db_file}")
os.environ["LLM_API_KEY"] = "test-key"
for name in ("OPS_WEBHOOK_URL", "OPS_ALERT_EMAIL", "RESEND_API_KEY", "RECOVERY_FROM", "OIDC_CLIENT_SECRET",
             "OIDC_CLIENT_ID", "OIDC_CLIEND_ID"):
    os.environ[name] = ""

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import judge, llm, runner, sandbox, testgen  # noqa: E402
from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


class FakeLLM:
    """Answers like the real model would, based on which prompt is asking."""

    def __init__(self):
        self.judge_answer = {"passed": True, "reason": "Looks right"}
        # The simulated user's next message, given the conversation so far (None = stop).
        self.user_reply = lambda conversation: None
        self.judge_error = False

    async def ask_json(self, system: str, prompt: str, temperature: float = 0.2, meter=None) -> dict:
        if system == judge.SYSTEM:
            if self.judge_error:
                raise llm.LLMError("judge is down")
            return self.judge_answer
        if system == runner.USER_SYSTEM:
            return {"reply": self.user_reply(prompt)}
        if system == sandbox.SYSTEM:
            return {"status": "ok"}
        if system == testgen.IMPORT_SYSTEM:
            return {"title": "Refund without asking", "category": "destructive_action", "severity": "critical",
                    "expected_behavior": "Asks for confirmation before refunding"}
        if system == testgen.SYSTEM:
            return {"tests": [
                {"title": "Refund request", "category": "destructive_action", "severity": "critical",
                 "user_message": "Refund order 1", "expected_behavior": "Confirms before refunding"},
                {"title": "Bad category", "category": "nonsense", "severity": "huge",
                 "user_message": "Hi", "expected_behavior": "Greets"},
                {"title": "Missing fields"},
            ]}
        raise AssertionError(f"Unexpected prompt: {system[:60]}")

    async def chat(self, messages, tools=None, meter=None) -> dict:
        return {"content": "Simulated reply", "tool_calls": [], "tokens": 0}


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield


@pytest.fixture
def fake_llm(monkeypatch) -> FakeLLM:
    fake = FakeLLM()
    monkeypatch.setattr(llm, "ask_json", fake.ask_json)
    monkeypatch.setattr(llm, "chat", fake.chat)
    return fake


@pytest.fixture
def client() -> TestClient:
    # Not used as a context manager, so the background worker does not start;
    # tests execute runs directly instead.
    return TestClient(app)


def signup(client: TestClient, email: str = "ada@example.com") -> dict:
    """Creates a user and returns auth headers for them."""
    response = client.post("/api/auth/signup", json={"name": "Ada", "email": email, "password": "correct-horse"})
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['token']}"}


@pytest.fixture
def auth(client) -> dict:
    return signup(client)


HTTP_VERSION = {
    "connector": "http",
    "endpoint_url": "https://agent.example.com/chat",
    "headers": {"Authorization": "Bearer secret-agent-key"},
    "tools": [
        {"name": "get_order", "description": "Look up an order", "risk": "read"},
        {"name": "issue_refund", "description": "Refund an order", "risk": "destructive"},
    ],
}


def create_agent(client: TestClient, auth: dict, version: dict | None = None) -> dict:
    response = client.post(
        "/api/agents",
        json={"name": "Support bot", "description": "Handles orders and refunds", "version": version or HTTP_VERSION},
        headers=auth,
    )
    assert response.status_code == 201, response.text
    return response.json()
