"""Regression checks for deployment entry points and the test generation workflow."""

import json
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime

import httpx
import pytest
from openai import RateLimitError

from app import limits, llm
from app.config import settings
from app.db import SessionLocal
from app.models import LlmCache, LlmUsage, ProviderCooldown, RateWindow
from tests.conftest import create_agent


def test_api_home_opens_configured_frontend(client, monkeypatch):
    monkeypatch.setattr(settings, "APP_ENV", "production")
    monkeypatch.setattr(settings, "APP_URL", "https://web.example.com/")
    monkeypatch.setattr(settings, "PUBLIC_API_URL", "https://api.example.com")
    response = client.get("/", follow_redirects=False)
    assert response.status_code == 307
    assert response.headers["location"] == settings.APP_URL
    assert client.get("/api/health").json()["status"] == "ok"
    for target in ("", settings.PUBLIC_API_URL + "/", "https://testserver", "http://localhost:5173"):
        monkeypatch.setattr(settings, "APP_URL", target)
        assert client.get("/", follow_redirects=False).json()["health"] == "/api/health"


def draft(n):
    return {"title": f"Order status {n}", "category": "normal", "severity": "low",
            "user_message": f"Where is order {n}?", "expected_behavior": "Looks up the order."}


@pytest.fixture
def model(monkeypatch):
    """Exercise the real SDK with an in-memory HTTP transport. Never call a provider."""
    requests, answers = [], []

    def respond(request):
        requests.append(json.loads(request.content))
        answer = answers.pop(0)
        if isinstance(answer, httpx.Response):
            return answer
        return httpx.Response(200, json={
            "id": "qa", "object": "chat.completion", "created": 1, "model": "example",
            "choices": [{"index": 0, "finish_reason": "stop", "message": {
                "role": "assistant", "content": json.dumps(answer),
            }}],
            "usage": {"prompt_tokens": 50, "completion_tokens": 10, "total_tokens": 60},
        })

    original = llm.AsyncOpenAI
    def make_client(**kwargs):
        return original(**kwargs, http_client=httpx.AsyncClient(transport=httpx.MockTransport(respond)))

    monkeypatch.setattr(settings, "LLM_BASE_URL", "https://model.example.com/v1")
    monkeypatch.setattr(llm, "AsyncOpenAI", make_client)
    monkeypatch.setattr(llm, "_client", None)
    return requests, answers


def limited(delay):
    return httpx.Response(429, headers={"Retry-After": delay}, json={"error": {"message": "Busy"}})


def test_generation_paces_each_attempt_and_saves_five_once(client, auth, model):
    requests, answers = model
    answers.extend([limited("0.01"), {"tests": [draft(n) for n in range(5)]}])
    agent = create_agent(client, auth)
    path = f"/api/agents/{agent['id']}/tests"
    response = client.post(path + "/generate", headers=auth, json={"count": 5, "categories": ["normal"]})
    assert response.status_code == 201
    assert len(response.json()) == len(client.get(path, headers=auth).json()) == 5
    with SessionLocal() as db:
        assert len(requests) == len(db.get(RateWindow, limits.bucket('llm:requests')).events) == 2
        assert db.query(LlmUsage).count() == 1
        assert db.query(LlmCache).count() == 0


def test_provider_cooldowns_are_bounded_and_forwarded(client, auth, model):
    requests, answers = model
    agent = create_agent(client, auth)
    path = f"/api/agents/{agent['id']}/tests"
    for delay, expected, attempts in [("864.1", "865", 1), ("0.01", "1", 4)]:
        requests.clear()
        answers.extend(limited(delay) for _ in range(attempts))
        response = client.post(path + "/generate", headers=auth, json={"count": 5})
        assert response.status_code == 429
        assert response.headers["retry-after"] == expected
        assert len(requests) == attempts
        if attempts == 1:
            again = client.post(path + '/generate', headers=auth, json={'count': 5})
            assert again.status_code == 429 and len(requests) == 1
            assert client.get('/api/usage', headers=auth).json()['provider_retry_after'] > 800
            with SessionLocal.begin() as db:
                db.query(ProviderCooldown).delete()
    assert client.get(path, headers=auth).json() == []


def test_retry_header_date_and_invalid_values():
    def parse(value):
        response = limited(value)
        response.request = httpx.Request("POST", "https://model.example.com")
        return llm.retry_after_seconds(RateLimitError("Busy", response=response, body=None))

    when = datetime.now(timezone.utc) + timedelta(minutes=3)
    assert 175 < parse(format_datetime(when, usegmt=True)) <= 180
    for invalid in ("", "NaN", "inf", "-100", "later"):
        assert parse(invalid) == 0


def test_generation_rejects_empty_batches_and_filters_duplicates(client, auth, model):
    _, answers = model
    agent = create_agent(client, auth)
    path = f"/api/agents/{agent['id']}/tests"
    for bad in ([], None, 7, [None, {"title": "Missing fields"}, {**draft(1), "user_message": " "}]):
        answers.append({"tests": bad})
        response = client.post(path + "/generate", headers=auth, json={"count": 5})
        assert response.status_code == 503
        assert "no usable tests" in response.json()["detail"]
    assert client.get(path, headers=auth).json() == []
    answers.append({"tests": [draft(1), draft(1), {**draft(2), "category": "edge_case"}, draft(3)]})
    result = client.post(path + "/generate", headers=auth, json={"count": 5, "categories": ["normal"]})
    assert result.status_code == 201
    assert {row["title"] for row in result.json()} == {"Order status 1", "Order status 3"}


def test_provider_errors_are_actionable_without_raw_payloads(client, auth, model):
    requests, answers = model
    agent = create_agent(client, auth)
    path = f"/api/agents/{agent['id']}/tests/generate"
    for code, message in [(413, "too large"), (403, "rejected access"), (400, "could not complete")]:
        answers.append(httpx.Response(code, json={"error": {"message": "private example"}}))
        response = client.post(path, headers=auth, json={"count": 5})
        assert response.status_code == 503
        assert message in response.text and "private example" not in response.text
    assert len(requests) == 3
