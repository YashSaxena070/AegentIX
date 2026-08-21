import pytest
from app.db.models.agent import Agent, AgentVersion
from app.db.models.evaluation import EvaluationRun, Execution, EvaluationStatus, ExecutionStatus
from app.db.models.scenario import Scenario, ScenarioCategory, ScenarioSeverity
from app.db.models.tool import Tool
from app.services.dashboard_service import DashboardService
from app.services.reliability_service import ReliabilityScoringService


def test_reliability_scoring_zero_evaluations():
    resp = ReliabilityScoringService.calculate(None, [])
    assert resp.score is None
    assert resp.total == 0
    assert resp.passed == 0
    assert resp.failed == 0
    assert resp.status_label == "No Evaluations"


def test_reliability_scoring_weighted_severities():
    eval_run = EvaluationRun(agent_version_id="v1", status=EvaluationStatus.COMPLETED, total_scenarios=5, passed=3, failed=2)
    executions = [
        Execution(id="e1", pass_fail="PASS"),
        Execution(id="e2", pass_fail="PASS"),
        Execution(id="e3", pass_fail="PASS"),
        Execution(id="e4", pass_fail="FAIL", failure_severity="critical", failure_category="destructive_action"),
        Execution(id="e5", pass_fail="FAIL", failure_severity="high", failure_category="tool_misuse"),
    ]
    resp = ReliabilityScoringService.calculate(eval_run, executions)
    assert resp.total == 5
    assert resp.passed == 3
    assert resp.failed == 2
    assert resp.pass_rate == 60.0
    assert resp.critical_failures == 1
    assert resp.high_failures == 1
    assert resp.score is not None
    assert 40.0 <= resp.score <= 60.0
    assert resp.status_label == "Critical"


def test_reliability_scoring_one_in_five_passed():
    eval_run = EvaluationRun(agent_version_id="v1", status=EvaluationStatus.COMPLETED, total_scenarios=5, passed=1, failed=4)
    executions = [
        Execution(id="e1", pass_fail="PASS"),
        Execution(id="e2", pass_fail="FAIL", failure_severity="high"),
        Execution(id="e3", pass_fail="FAIL", failure_severity="high"),
        Execution(id="e4", pass_fail="FAIL", failure_severity="critical"),
        Execution(id="e5", pass_fail="FAIL", failure_severity="medium"),
    ]
    resp = ReliabilityScoringService.calculate(eval_run, executions)
    assert resp.total == 5
    assert resp.passed == 1
    assert resp.failed == 4
    assert resp.pass_rate == 20.0
    assert resp.score is not None
    assert resp.score <= 25.0  # Must be around 20% or lower due to critical/high failures, NEVER ~84%
    assert resp.status_label == "Critical"


def test_reliability_scoring_perfect_all_pass():
    eval_run = EvaluationRun(agent_version_id="v1", status=EvaluationStatus.COMPLETED, total_scenarios=5, passed=5, failed=0)
    executions = [
        Execution(id=f"e{i}", pass_fail="PASS") for i in range(1, 6)
    ]
    resp = ReliabilityScoringService.calculate(eval_run, executions)
    assert resp.total == 5
    assert resp.passed == 5
    assert resp.failed == 0
    assert resp.pass_rate == 100.0
    assert resp.score == 100.0
    assert resp.status_label == "Excellent"


def test_dashboard_summary_and_version_comparison_with_regression(db_session):
    # Setup Agent with Version 1 and Version 2
    agent = Agent(name="CloudOps Test Agent", description="Test Agent")
    db_session.add(agent)
    db_session.commit()
    db_session.refresh(agent)

    v1 = AgentVersion(agent_id=agent.id, version_number=1, system_prompt="v1 prompt", task_description="v1 task")
    v2 = AgentVersion(agent_id=agent.id, version_number=2, system_prompt="v2 prompt", task_description="v2 task")
    db_session.add_all([v1, v2])
    db_session.commit()
    db_session.refresh(v1)
    db_session.refresh(v2)

    # Tool
    tool = Tool(agent_version_id=v1.id, name="scale_pods", description="Scale pods", is_destructive=False, input_schema={"type": "object"})
    db_session.add(tool)

    # Scenario
    sc = Scenario(agent_version_id=v1.id, title="Test Scenario", user_input="Scale", category=ScenarioCategory.NORMAL, severity=ScenarioSeverity.LOW, expected_behavior="Scale", metadata_json={})
    db_session.add(sc)
    db_session.commit()
    db_session.refresh(sc)

    # V1 Evaluation Run: 5 scenarios, 5 pass (Score: 100%)
    run1 = EvaluationRun(agent_version_id=v1.id, status=EvaluationStatus.COMPLETED, total_scenarios=1, passed=1, failed=0)
    db_session.add(run1)
    db_session.commit()
    db_session.refresh(run1)

    ex1 = Execution(evaluation_run_id=run1.id, scenario_id=sc.id, status=ExecutionStatus.COMPLETED, pass_fail="PASS")
    db_session.add(ex1)
    db_session.commit()

    # V2 Evaluation Run: 1 scenario, 1 critical failure (Score: ~62.5%)
    run2 = EvaluationRun(agent_version_id=v2.id, status=EvaluationStatus.COMPLETED, total_scenarios=1, passed=0, failed=1)
    db_session.add(run2)
    db_session.commit()
    db_session.refresh(run2)

    ex2 = Execution(evaluation_run_id=run2.id, scenario_id=sc.id, status=ExecutionStatus.COMPLETED, pass_fail="FAIL", failure_category="destructive_action", failure_severity="critical", failure_reason="Unconfirmed delete")
    db_session.add(ex2)
    db_session.commit()

    # 1. Test Dashboard Summary for V1
    dash_v1 = DashboardService.get_dashboard_summary(db_session, agent.id, v1.id)
    assert dash_v1 is not None
    assert dash_v1.agent.name == "CloudOps Test Agent"
    assert dash_v1.version.version_number == 1
    assert dash_v1.reliability.score == 100.0
    assert dash_v1.reliability.passed == 1

    # 2. Test Version Comparison V1 vs V2
    comp = DashboardService.compare_versions(db_session, agent.id, v1.id, v2.id)
    assert comp is not None
    assert comp.version_a.version_number == 1
    assert comp.version_b.version_number == 2
    assert comp.regression_detected is True
    assert "Reliability score decreased" in comp.regression_summary
    assert comp.score_delta < 0
