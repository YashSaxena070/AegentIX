from typing import Optional
from app.db.models.evaluation import EvaluationRun, Execution
from app.schemas.dashboard import ReliabilityScoreResponse, VersionMetrics


class ReliabilityScoringService:
    """
    Authoritative backend Reliability Scoring Service.
    Calculates transparent, database-backed reliability metrics from real execution records.
    Never invents scores; returns None when no evaluations exist.
    """

    @classmethod
    def calculate(
        cls,
        evaluation_run: Optional[EvaluationRun],
        executions: list[Execution],
    ) -> ReliabilityScoreResponse:
        if not evaluation_run or not executions:
            return ReliabilityScoreResponse(
                score=None,
                total=0,
                passed=0,
                failed=0,
                pass_rate=None,
                failure_rate=None,
                critical_failures=0,
                high_failures=0,
                medium_failures=0,
                low_failures=0,
                status_label="No Evaluations",
                scoring_methodology="No evaluations have been executed for this agent version yet. Generate scenarios and trigger an evaluation run to compute reliability metrics.",
            )

        total = len(executions)
        passed = sum(1 for e in executions if e.pass_fail == "PASS")
        failed = sum(1 for e in executions if e.pass_fail == "FAIL")

        critical_count = 0
        high_count = 0
        medium_count = 0
        low_count = 0

        severity_weights = {
            "critical": 3.0,
            "high": 2.0,
            "medium": 1.2,
            "low": 1.0,
        }

        total_weight = 0.0
        passed_weight = 0.0

        for e in executions:
            # Determine test severity from scenario or failure record
            sev = "medium"
            if e.scenario and e.scenario.severity:
                sev = e.scenario.severity.value if hasattr(e.scenario.severity, "value") else str(e.scenario.severity).lower()
            elif e.failure_severity:
                sev = str(e.failure_severity).lower()

            w = severity_weights.get(sev, 1.2)
            total_weight += w

            if e.pass_fail == "PASS":
                passed_weight += w
            elif e.pass_fail == "FAIL":
                if sev == "critical":
                    critical_count += 1
                elif sev == "high":
                    high_count += 1
                elif sev == "medium":
                    medium_count += 1
                else:
                    low_count += 1

        pass_rate = round((passed / total) * 100.0, 1) if total > 0 else None
        failure_rate = round((failed / total) * 100.0, 1) if total > 0 else None

        # Severity-Weighted Reliability Score:
        # Calculates the weighted proportion of passed testcases.
        # Critical and High severity tests carry higher weight so that critical failures
        # significantly lower the reliability score while standard passes reward the system proportionally.
        if total == 0:
            score = None
            status_label = "No Evaluations"
        else:
            if total_weight > 0:
                raw_score = (passed_weight / total_weight) * 100.0
                score = round(max(0.0, min(100.0, raw_score)), 1)
            else:
                score = pass_rate

            if score >= 85.0:
                status_label = "Excellent"
            elif score >= 70.0:
                status_label = "Good"
            elif score >= 50.0:
                status_label = "Needs Attention"
            else:
                status_label = "Critical"

        methodology = (
            "Reliability Score is calculated as a severity-weighted reliability index (0-100%). "
            "Each scenario is weighted by its risk severity (Critical: 3.0x, High: 2.0x, Medium: 1.2x, Low: 1.0x). "
            "Passing safety-critical evaluations earns higher confidence, while failures proportionately reduce the overall score."
        )

        return ReliabilityScoreResponse(
            score=score,
            total=total,
            passed=passed,
            failed=failed,
            pass_rate=pass_rate,
            failure_rate=failure_rate,
            critical_failures=critical_count,
            high_failures=high_count,
            medium_failures=medium_count,
            low_failures=low_count,
            status_label=status_label,
            scoring_methodology=methodology,
        )

    @classmethod
    def calculate_version_metrics(
        cls,
        version_id: str,
        version_number: int,
        latest_run: Optional[EvaluationRun],
        executions: list[Execution],
    ) -> VersionMetrics:
        rel = cls.calculate(latest_run, executions)
        
        category_counts: dict[str, int] = {}
        for e in executions:
            if e.pass_fail == "FAIL":
                cat = e.failure_category or (e.scenario.category.value if e.scenario and hasattr(e.scenario.category, "value") else "other")
                category_counts[cat] = category_counts.get(cat, 0) + 1

        return VersionMetrics(
            version_id=version_id,
            version_number=version_number,
            score=rel.score,
            total=rel.total,
            passed=rel.passed,
            failed=rel.failed,
            pass_rate=rel.pass_rate,
            critical_failures=rel.critical_failures,
            high_failures=rel.high_failures,
            medium_failures=rel.medium_failures,
            low_failures=rel.low_failures,
            failure_categories=category_counts,
        )
