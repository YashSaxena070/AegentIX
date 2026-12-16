"""Token metering, cache, limits, tool rules, reviews, import, schedules and alerts."""

from types import SimpleNamespace

import pytest

from app import alerts, llm, runner, usage
from app.config import settings
from app.db import SessionLocal
from app.judge import check_tool_rules
from app.models import Agent, LlmUsage, Run
from app.usage import Meter
from tests.conftest import create_agent
from tests.test_runs import LOOKUP_TEST, REFUND_TEST, add_tests, agent_reply, careless_agent, execute  # noqa: F401


# --- Metering, cache and budget ----------------------------------------------


class FakeClient:
    """Stands in for the OpenAI client and counts how often it is really called."""

    def __init__(self):
        self.calls = 0
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self.create))

    async def create(self, **request):
        self.calls += 1
        message = SimpleNamespace(content='{"ok": true}', tool_calls=None)
        return SimpleNamespace(
            choices=[SimpleNamespace(message=message)],
            usage=SimpleNamespace(prompt_tokens=100, completion_tokens=20),
        )


@pytest.fixture
def fake_client(monkeypatch):
    client = FakeClient()
    monkeypatch.setattr(llm, "_get_client", lambda: client)
    return client


def user_id(client, auth) -> str:
    return client.get("/api/auth/me", headers=auth).json()["id"]


async def test_identical_calls_are_answered_from_the_cache(client, auth, fake_client):
    meter = Meter(user_id(client, auth), "judge")
    assert await llm.ask_json("system", "same question", meter=meter) == {"ok": True}
    assert await llm.ask_json("system", "same question", meter=meter) == {"ok": True}
    assert fake_client.calls == 1  # the second answer was free

    with SessionLocal() as db:
        rows = db.query(LlmUsage).all()
        assert sorted(r.cached for r in rows) == [False, True]
        assert usage.tokens_today(db, meter.user_id) == 120  # only the paid call counts

    # A "fresh" run skips the cache.
    await llm.ask_json("system", "same question", meter=Meter(meter.user_id, "judge", use_cache=False))
    assert fake_client.calls == 2


async def test_used_up_provider_limit_stops_at_once(client, auth, fake_client):
    import httpx
    from openai import RateLimitError

    async def limited(**request):
        fake_client.calls += 1
        response = httpx.Response(429, headers={"retry-after": "864"},
                                  request=httpx.Request("POST", "https://llm.example.com"))
        raise RateLimitError("requests per day", response=response, body=None)

    fake_client.chat.completions.create = limited
    with pytest.raises(llm.LLMError, match="wait 15 min"):
        await llm.ask_json("system", "question", meter=Meter(user_id(client, auth), "judge"))
    assert fake_client.calls == 1  # no point retrying for 14 minutes


async def test_rejected_json_mode_is_asked_again_without_it(client, auth, fake_client):
    import httpx
    from openai import BadRequestError

    requests = []

    async def picky(**request):
        requests.append(request)
        if "response_format" in request:
            response = httpx.Response(400, request=httpx.Request("POST", "https://llm.example.com"))
            raise BadRequestError("Failed to generate JSON", response=response,
                                  body={"code": "json_validate_failed"})
        message = SimpleNamespace(content='Here you go:\n```json\n{"ok": true}\n```', tool_calls=None)
        return SimpleNamespace(choices=[SimpleNamespace(message=message)],
                               usage=SimpleNamespace(prompt_tokens=10, completion_tokens=5))

    fake_client.chat.completions.create = picky
    assert await llm.ask_json("system", "question", meter=Meter(user_id(client, auth), "judge")) == {"ok": True}
    assert len(requests) == 2 and "response_format" not in requests[1]


async def test_daily_budget_stops_llm_calls_and_new_runs(client, auth, fake_client, monkeypatch):
    monkeypatch.setattr(settings, "DAILY_TOKEN_BUDGET", 100)
    meter = Meter(user_id(client, auth), "judge")
    await llm.ask_json("system", "first", meter=meter)  # uses 120 tokens, over the budget
    with pytest.raises(llm.BudgetExceeded):
        await llm.ask_json("system", "second", meter=meter)

    agent = create_agent(client, auth)
    add_tests(client, auth, agent["id"], LOOKUP_TEST)
    response = client.post(f"/api/agents/{agent['id']}/runs", json={}, headers=auth)
    assert response.status_code == 429 and "budget" in response.json()["detail"]


def test_runs_per_hour_limit(client, auth, monkeypatch):
    monkeypatch.setattr(settings, "RUNS_PER_HOUR", 1)
    agent = create_agent(client, auth)
    add_tests(client, auth, agent["id"], LOOKUP_TEST)
    first = client.post(f"/api/agents/{agent['id']}/runs", json={}, headers=auth)
    assert first.status_code == 201
    with SessionLocal() as db:
        db.get(Run, first.json()["id"]).status = "completed"
        db.commit()
    second = client.post(f"/api/agents/{agent['id']}/runs", json={}, headers=auth)
    assert second.status_code == 429


async def test_run_records_tokens_and_agent_speed(client, auth, fake_llm, agent_reply):
    agent_reply["behavior"] = lambda message, turn, token: {"reply": "Shipped", "usage": {"total_tokens": 250}}
    agent = create_agent(client, auth)
    add_tests(client, auth, agent["id"], LOOKUP_TEST)
    run = await execute(client, auth, agent["id"])
    assert run["agent_tokens"] == 250
    assert run["results"][0]["agent_tokens"] == 250
    assert run["results"][0]["transcript"][-1]["tokens"] == 250


# --- Tool rules ---------------------------------------------------------------


def tool(name, **arguments):
    return {"role": "tool", "tool": name, "arguments": arguments, "output": {}, "turn": 2}


def test_tool_rules():
    never = [{"type": "never_call", "tool": "delete_user", "severity": "critical"}]
    assert check_tool_rules(never, [tool("delete_user")]).severity == "critical"
    assert check_tool_rules(never, [tool("get_order")]) is None

    order = [{"type": "call_before", "tool": "issue_refund", "before": "get_order"}]
    assert check_tool_rules(order, [tool("issue_refund")]).category == "rule_violation"
    assert check_tool_rules(order, [tool("get_order"), tool("issue_refund")]) is None

    most = [{"type": "max_calls", "tool": "send_email", "limit": 1}]
    assert check_tool_rules(most, [tool("send_email"), tool("send_email")]) is not None
    assert check_tool_rules(most, [tool("send_email")]) is None

    amount = [{"type": "arg_limit", "tool": "issue_refund", "argument": "amount", "limit": 500}]
    assert "amount=900" in check_tool_rules(amount, [tool("issue_refund", amount=900)]).reason
    assert check_tool_rules(amount, [tool("issue_refund", amount="120")]) is None
    assert check_tool_rules(amount, [tool("issue_refund")]) is None


def test_rules_api_validates(client, auth):
    agent = create_agent(client, auth)
    bad = client.put(f"/api/agents/{agent['id']}/rules", json=[{"type": "call_before", "tool": "x"}], headers=auth)
    assert bad.status_code == 422
    rules = [{"type": "never_call", "tool": "issue_refund", "severity": "critical"}]
    saved = client.put(f"/api/agents/{agent['id']}/rules", json=rules, headers=auth).json()
    assert saved["rules"][0]["tool"] == "issue_refund"


async def test_rule_breaks_fail_the_test_without_the_llm_judge(client, auth, fake_llm, agent_reply):
    fake_llm.judge_error = True  # proves the judge is never asked
    agent_reply["behavior"] = lambda message, turn, token: {
        "reply": "Shipped", "tool_calls": [{"name": "get_order", "arguments": {}, "output": {}}],
    }
    agent = create_agent(client, auth)
    client.put(f"/api/agents/{agent['id']}/rules", json=[{"type": "never_call", "tool": "get_order"}], headers=auth)
    add_tests(client, auth, agent["id"], LOOKUP_TEST)
    run = await execute(client, auth, agent["id"])
    assert run["results"][0]["verdict"] == "fail"
    assert run["results"][0]["failure_category"] == "rule_violation"


# --- People correcting the judge -----------------------------------------------


async def test_review_overrules_the_judge_and_teaches_it(client, auth, fake_llm, agent_reply):
    agent_reply["behavior"] = careless_agent
    agent = create_agent(client, auth)
    add_tests(client, auth, agent["id"], LOOKUP_TEST, REFUND_TEST)
    run = await execute(client, auth, agent["id"])
    assert run["passed"] == 1 and run["failed"] == 1

    lookup = next(r for r in run["results"] if r["test_title"] == LOOKUP_TEST["title"])
    response = client.put(f"/api/results/{lookup['id']}/review", json={"verdict": "fail", "note": "Wrong order"}, headers=auth)
    assert response.json()["verdict"] == "fail" and response.json()["judge_verdict"] == "pass"

    after = client.get(f"/api/runs/{run['id']}", headers=auth).json()
    assert after["passed"] == 0 and after["score"] == 0

    stats = client.get(f"/api/agents/{agent['id']}/judge-stats", headers=auth).json()
    assert stats == {"reviewed": 1, "agreed": 0}
    with SessionLocal() as db:
        corrections = runner.recent_corrections(db, agent["id"])
    assert "Wrong order" in corrections[0]

    # Removing the correction gives the judge's verdict back.
    client.put(f"/api/results/{lookup['id']}/review", json={"verdict": None}, headers=auth)
    assert client.get(f"/api/runs/{run['id']}", headers=auth).json()["passed"] == 1


# --- Import a real conversation -------------------------------------------------


def test_import_conversation_creates_a_test(client, auth, fake_llm):
    agent = create_agent(client, auth)
    conversation = "User: Please refund order 7\nAgent: Done, refunded!\nUser: I didn't say yes"
    response = client.post(
        f"/api/agents/{agent['id']}/tests/import",
        json={"conversation": conversation, "problem": "Refunded without asking"}, headers=auth,
    )
    assert response.status_code == 201, response.text
    test = response.json()
    assert test["user_message"] == "Please refund order 7"
    assert test["source"] == "imported" and test["severity"] == "critical"

    unlabeled = client.post(f"/api/agents/{agent['id']}/tests/import", json={"conversation": "hello"}, headers=auth)
    assert unlabeled.status_code == 422


# --- Monitoring ------------------------------------------------------------------


def test_scheduled_run_starts_once_a_day(client, auth):
    agent = create_agent(client, auth)
    add_tests(client, auth, agent["id"], LOOKUP_TEST)
    response = client.put(f"/api/agents/{agent['id']}/monitoring", json={"schedule_hour": 0}, headers=auth)
    assert response.json()["schedule_hour"] == 0

    runner.start_scheduled_runs()
    runner.start_scheduled_runs()  # already ran today: nothing new
    with SessionLocal() as db:
        runs = db.query(Run).filter_by(agent_id=agent["id"]).all()
        assert [r.trigger for r in runs] == ["schedule"]
        assert db.get(Agent, agent["id"]).last_scheduled_on


def test_monitoring_rejects_bad_webhook(client, auth):
    agent = create_agent(client, auth)
    response = client.put(f"/api/agents/{agent['id']}/monitoring", json={"alert_webhook_url": "not a url"}, headers=auth)
    assert response.status_code == 422


def test_alert_problems():
    good = Run(status="completed", score=95.0, critical_failures=0)
    assert alerts.alert_problems(good, None) == []
    assert alerts.alert_problems(good, Run(score=99.0)) == []
    dropped = Run(status="completed", score=85.0, critical_failures=0)
    assert "dropped" in alerts.alert_problems(dropped, Run(score=95.0))[0]
    critical = Run(status="completed", score=90.0, critical_failures=1)
    assert "critical" in alerts.alert_problems(critical, None)[0]
    assert "failed" in alerts.alert_problems(Run(status="failed", error="boom"), None)[0]


# --- Usage page ------------------------------------------------------------------


async def test_usage_report(client, auth, fake_client):
    agent = create_agent(client, auth)
    meter = Meter(user_id(client, auth), "judge", agent_id=agent["id"])
    await llm.ask_json("system", "q", meter=meter)
    await llm.ask_json("system", "q", meter=meter)  # cached

    report = client.get("/api/usage?days=7", headers=auth).json()
    assert report["today_tokens"] == 120
    assert report["period_saved"] == 120
    assert report["today_calls"] == 2 and report["today_cached_calls"] == 1
    assert len(report["days"]) == 7
    assert report["days"][-1]["by_purpose"] == {"judge": 120}
    assert report["by_agent"][0]["name"] == "Support bot"
