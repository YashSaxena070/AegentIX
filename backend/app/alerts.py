"""Tells the team when a run goes wrong, through the agent's alert webhook.

The message is posted as {"text": ..., "content": ...}, which Slack and
Discord incoming webhooks both understand. A run triggers an alert when:
  * it failed to finish;
  * it does not pass the release check (score under 80, or a critical failure);
  * its score dropped 5+ points since the agent's previous completed run.
"""

import logging

import httpx

from app.config import settings
from app.connectors import AgentError, post_json
from app.db import SessionLocal
from app.models import Run
from app.policy import release

log = logging.getLogger("aegentix.alerts")

SCORE_DROP_POINTS = 5


def alert_problems(run: Run, previous: Run | None) -> list[str]:
    _, problems = release(run)
    if previous and previous.score is not None and run.score is not None and run.score <= previous.score - SCORE_DROP_POINTS:
        problems.append(f"score dropped from {previous.score} to {run.score}")
    return problems


async def alert_if_needed(run_id: str) -> None:
    with SessionLocal() as db:
        run = db.get(Run, run_id)
        agent = run.version.agent
        if not agent.alert_webhook_url:
            return
        previous = (
            db.query(Run)
            .filter(Run.agent_id == agent.id, Run.status == "completed", Run.id != run.id, Run.created_at < run.created_at)
            .order_by(Run.created_at.desc()).first()
        )
        problems = alert_problems(run, previous)
        if not problems:
            return
        kind = "Scheduled run" if run.trigger == "schedule" else "Run"
        text = (
            f"Aegentix: {kind} of {agent.name} v{run.version.number} needs attention: {'; '.join(problems)}. "
            f"{settings.APP_URL.rstrip('/')}/runs/{run.id}"
        )
        url = agent.alert_webhook_url

    try:
        response = await post_json(url, {"text": text, "content": text}, {}, timeout=10)
        if response.status_code >= 400:
            log.warning("Alert webhook for run %s returned HTTP %s", run_id, response.status_code)
    except (AgentError, httpx.HTTPError) as e:
        log.warning("Could not send alert for run %s: %s", run_id, e)
