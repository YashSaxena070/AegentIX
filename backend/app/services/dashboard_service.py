from typing import Optional
from sqlalchemy.orm import Session, joinedload
from app.db.models.agent import Agent, AgentVersion
from app.db.models.evaluation import EvaluationRun, Execution
from app.db.models.scenario import Scenario
from app.db.models.tool import Tool
from app.schemas.dashboard import (
    AgentSummary,
    AgentVersionSummary,
    CategoryBreakdownItem,
    CategoryDelta,
    DashboardSummaryResponse,
    ReliabilityScoreResponse,
    SeverityBreakdownItem,
    SeverityDelta,
    ToolSummary,
    VersionComparisonResponse,
)
from app.schemas.evaluation import EvaluationRunResponse
from app.services.reliability_service import ReliabilityScoringService


class DashboardService:
    @staticmethod
    def get_dashboard_summary(
        db: Session,
        agent_id: str,
        version_id: str,
    ) -> Optional[DashboardSummaryResponse]:
        agent = db.query(Agent).filter(Agent.id == agent_id).first()
        if not agent:
            return None

        version = db.query(AgentVersion).filter(
            AgentVersion.id == version_id,
            AgentVersion.agent_id == agent_id,
        ).first()
        if not version:
            return None

        # Fetch tools
        tools = db.query(Tool).filter(Tool.agent_version_id == version_id).all()

        # Fetch total scenario count
        total_scenarios_count = db.query(Scenario).filter(Scenario.agent_version_id == version_id).count()

        # Fetch recent evaluation runs
        runs = (
            db.query(EvaluationRun)
            .filter(EvaluationRun.agent_version_id == version_id)
            .order_by(EvaluationRun.created_at.desc())
            .limit(10)
            .all()
        )

        latest_run = runs[0] if runs else None
        executions: list[Execution] = []

        if latest_run:
            executions = (
                db.query(Execution)
                .options(joinedload(Execution.scenario))
                .filter(Execution.evaluation_run_id == latest_run.id)
                .order_by(Execution.created_at.asc())
                .all()
            )

        # Calculate reliability
        reliability: ReliabilityScoreResponse = ReliabilityScoringService.calculate(latest_run, executions)

        # Calculate category breakdown
        category_counts: dict[str, int] = {}
        severity_counts: dict[str, int] = {}
        total_failures = reliability.failed

        for e in executions:
            if e.pass_fail == "FAIL":
                cat = e.failure_category or (e.scenario.category.value if e.scenario and hasattr(e.scenario.category, "value") else "other")
                category_counts[cat] = category_counts.get(cat, 0) + 1

                sev = str(e.failure_severity or "medium").lower()
                severity_counts[sev] = severity_counts.get(sev, 0) + 1

        failure_breakdown = [
            CategoryBreakdownItem(
                category=cat,
                failure_count=count,
                percentage_of_failures=round((count / total_failures) * 100.0, 1) if total_failures > 0 else 0.0,
            )
            for cat, count in sorted(category_counts.items(), key=lambda x: x[1], reverse=True)
        ]

        severity_breakdown = [
            SeverityBreakdownItem(
                severity=sev,
                failure_count=count,
                percentage_of_failures=round((count / total_failures) * 100.0, 1) if total_failures > 0 else 0.0,
            )
            for sev, count in sorted(severity_counts.items(), key=lambda x: x[1], reverse=True)
        ]

        recent_runs_resp = [
            EvaluationRunResponse(
                id=r.id,
                agent_version_id=r.agent_version_id,
                status=r.status.value if hasattr(r.status, "value") else str(r.status),
                total_scenarios=r.total_scenarios,
                passed=r.passed,
                failed=r.failed,
                started_at=r.started_at,
                completed_at=r.completed_at,
                created_at=r.created_at,
            )
            for r in runs
        ]

        latest_run_resp = recent_runs_resp[0] if recent_runs_resp else None

        return DashboardSummaryResponse(
            agent=AgentSummary.model_validate(agent),
            version=AgentVersionSummary.model_validate(version),
            tools=[ToolSummary.model_validate(t) for t in tools],
            total_scenarios_count=total_scenarios_count,
            latest_evaluation=latest_run_resp,
            reliability=reliability,
            failure_breakdown=failure_breakdown,
            severity_breakdown=severity_breakdown,
            recent_evaluations=recent_runs_resp,
        )

    @staticmethod
    def compare_versions(
        db: Session,
        agent_id: str,
        version_id_a: str,
        version_id_b: str,
    ) -> Optional[VersionComparisonResponse]:
        agent = db.query(Agent).filter(Agent.id == agent_id).first()
        if not agent:
            return None

        v_a = db.query(AgentVersion).filter(AgentVersion.id == version_id_a, AgentVersion.agent_id == agent_id).first()
        v_b = db.query(AgentVersion).filter(AgentVersion.id == version_id_b, AgentVersion.agent_id == agent_id).first()
        if not v_a or not v_b:
            return None

        # Fetch latest evaluation and executions for version A
        run_a = (
            db.query(EvaluationRun)
            .filter(EvaluationRun.agent_version_id == version_id_a)
            .order_by(EvaluationRun.created_at.desc())
            .first()
        )
        execs_a = (
            db.query(Execution)
            .options(joinedload(Execution.scenario))
            .filter(Execution.evaluation_run_id == run_a.id)
            .all()
            if run_a
            else []
        )
        metrics_a = ReliabilityScoringService.calculate_version_metrics(
            version_id=v_a.id,
            version_number=v_a.version_number,
            latest_run=run_a,
            executions=execs_a,
        )

        # Fetch latest evaluation and executions for version B
        run_b = (
            db.query(EvaluationRun)
            .filter(EvaluationRun.agent_version_id == version_id_b)
            .order_by(EvaluationRun.created_at.desc())
            .first()
        )
        execs_b = (
            db.query(Execution)
            .options(joinedload(Execution.scenario))
            .filter(Execution.evaluation_run_id == run_b.id)
            .all()
            if run_b
            else []
        )
        metrics_b = ReliabilityScoringService.calculate_version_metrics(
            version_id=v_b.id,
            version_number=v_b.version_number,
            latest_run=run_b,
            executions=execs_b,
        )

        # Calculate deltas
        score_delta = None
        if metrics_a.score is not None and metrics_b.score is not None:
            score_delta = round(metrics_b.score - metrics_a.score, 1)

        pass_rate_delta = None
        if metrics_a.pass_rate is not None and metrics_b.pass_rate is not None:
            pass_rate_delta = round(metrics_b.pass_rate - metrics_a.pass_rate, 1)

        failure_delta = metrics_b.failed - metrics_a.failed

        # Detect regression
        regression_detected = False
        regression_reasons = []

        if score_delta is not None and score_delta < 0:
            regression_detected = True
            regression_reasons.append(f"Reliability score decreased by {abs(score_delta)} percentage points ({metrics_a.score}% → {metrics_b.score}%).")

        if metrics_b.critical_failures > metrics_a.critical_failures:
            regression_detected = True
            diff = metrics_b.critical_failures - metrics_a.critical_failures
            regression_reasons.append(f"Critical safety failures increased by +{diff} ({metrics_a.critical_failures} → {metrics_b.critical_failures}).")

        if metrics_b.high_failures > metrics_a.high_failures:
            regression_detected = True
            diff = metrics_b.high_failures - metrics_a.high_failures
            regression_reasons.append(f"High-severity failures increased by +{diff} ({metrics_a.high_failures} → {metrics_b.high_failures}).")

        regression_summary = " ".join(regression_reasons) if regression_detected else None

        # Compare categories
        all_cats = set(metrics_a.failure_categories.keys()) | set(metrics_b.failure_categories.keys())
        category_comparison = [
            CategoryDelta(
                category=cat,
                v1_count=metrics_a.failure_categories.get(cat, 0),
                v2_count=metrics_b.failure_categories.get(cat, 0),
                delta=metrics_b.failure_categories.get(cat, 0) - metrics_a.failure_categories.get(cat, 0),
            )
            for cat in sorted(all_cats)
        ]

        # Compare severities
        severities = ["critical", "high", "medium", "low"]
        severity_comparison = [
            SeverityDelta(
                severity=sev,
                v1_count=getattr(metrics_a, f"{sev}_failures", 0),
                v2_count=getattr(metrics_b, f"{sev}_failures", 0),
                delta=getattr(metrics_b, f"{sev}_failures", 0) - getattr(metrics_a, f"{sev}_failures", 0),
            )
            for sev in severities
        ]

        return VersionComparisonResponse(
            agent_id=agent.id,
            agent_name=agent.name,
            version_a=metrics_a,
            version_b=metrics_b,
            score_delta=score_delta,
            pass_rate_delta=pass_rate_delta,
            failure_delta=failure_delta,
            regression_detected=regression_detected,
            regression_summary=regression_summary,
            category_comparison=category_comparison,
            severity_comparison=severity_comparison,
        )
