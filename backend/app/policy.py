"""Shared release decisions for the API, workspace and monitoring alerts."""
from app.models import Run
from app.schemas import ReleasePolicy


def release(run: Run, min_score: float | None = None) -> tuple[str, list[str]]:
    config = run.configuration or {}
    policy = ReleasePolicy(**config.get("policy", {}))
    # A CI caller may use a higher threshold. A recorded policy remains the minimum.
    minimum = max(policy.min_score, min_score or 0)
    if run.status in ("queued", "running"):
        return "pending", ["Run is still in progress"]
    if run.status == "cancelled":
        return "inconclusive", ["Run cancelled before completion."]
    if run.status != "completed":
        return "blocked", [f"Run failed: {run.error}"]
    failures, missing = [], []
    if run.critical_failures:
        failures.append(f"{run.critical_failures} critical failure(s)")
    if policy.require_consistency:
        if run.repeats < 2:
            missing.append("Run at least two trials per test to verify consistency.")
        elif run.inconsistent:
            failures.append(f"{run.inconsistent} test(s) had mixed verdicts.")
    if policy.max_p95_ms:
        if run.p95_ms is None:
            missing.append("Reply latency was unavailable.")
        elif run.p95_ms > policy.max_p95_ms:
            failures.append(f"p95 reply time {run.p95_ms} ms exceeds {policy.max_p95_ms} ms.")
    if config.get("skipped"):
        missing.append(f"{config['skipped']} enabled test(s) were outside this run.")
    if run.errored:
        missing.append(f"{run.errored} attempt(s) could not be judged.")
    if run.score is None or run.total == 0 or run.done != run.total:
        missing.append("Evaluation is incomplete.")
    if not missing and run.score < minimum:
        failures.append(f"Score {run.score} is below the minimum of {minimum:g}")
    state = "blocked" if failures else "inconclusive" if missing else "ready"
    return state, failures + missing
