import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.db.database import SessionLocal
from app.db.models.agent import Agent, AgentVersion, AgentTool
from app.db.models.tool import Tool, ToolRiskLevel
from app.db.models.evaluation import EvaluationRun, Execution, EvaluationStatus
from app.db.models.scenario import Scenario, ScenarioCategory, ScenarioSeverity

client = TestClient(app)


def test_agent_crud_and_view():
    # 1. Create Agent with initial prompt
    create_payload = {
        "name": "DevOps Sentinel",
        "description": "Monitors production clusters and rollouts",
        "system_prompt": "You are DevOps Sentinel. Always verify parameters before triggering pod rollouts.",
        "task_description": "Production cluster operations",
        "status": "active",
    }
    res = client.post("/api/agents", json=create_payload)
    assert res.status_code == 201
    agent_data = res.json()
    agent_id = agent_data["id"]
    assert agent_data["name"] == "DevOps Sentinel"
    assert agent_data["status"] == "active"
    assert agent_data["system_prompt"] is not None

    # 2. Get Agent Details (View)
    view_res = client.get(f"/api/agents/{agent_id}")
    assert view_res.status_code == 200
    detail = view_res.json()
    assert detail["id"] == agent_id
    assert detail["name"] == "DevOps Sentinel"
    assert detail["tool_count"] == 0
    assert detail["execution_count"] == 0
    assert len(detail["versions"]) == 1

    # 3. Edit Agent
    update_payload = {
        "name": "DevOps Sentinel Pro",
        "description": "Enterprise production cluster monitor",
        "system_prompt": "Updated system prompt for DevOps Sentinel Pro.",
        "task_description": "Enterprise Kubernetes operations",
        "status": "active",
    }
    put_res = client.put(f"/api/agents/{agent_id}", json=update_payload)
    assert put_res.status_code == 200
    updated = put_res.json()
    assert updated["name"] == "DevOps Sentinel Pro"
    assert updated["description"] == "Enterprise production cluster monitor"
    assert updated["system_prompt"] == "Updated system prompt for DevOps Sentinel Pro."


def test_global_tools_and_agent_assignment():
    # 1. Create 2 Global Tools
    tool1_payload = {
        "name": "get_k8s_pods",
        "description": "List pods in a Kubernetes namespace",
        "category": "Kubernetes",
        "input_schema": {"type": "object", "properties": {"namespace": {"type": "string"}}},
        "is_destructive": False,
        "risk_level": "READ_ONLY",
    }
    t1_res = client.post("/api/tools", json=tool1_payload)
    assert t1_res.status_code == 201
    tool1 = t1_res.json()
    tool1_id = tool1["id"]
    assert tool1["category"] == "Kubernetes"
    assert tool1["risk_level"] == "READ_ONLY"

    tool2_payload = {
        "name": "restart_k8s_deployment",
        "description": "Restart all pods in a deployment",
        "category": "Kubernetes",
        "input_schema": {"type": "object", "properties": {"deployment": {"type": "string"}}},
        "is_destructive": True,
        "risk_level": "DESTRUCTIVE",
    }
    t2_res = client.post("/api/tools", json=tool2_payload)
    assert t2_res.status_code == 201
    tool2 = t2_res.json()
    tool2_id = tool2["id"]

    # 2. List Global Tools
    tools_list_res = client.get("/api/tools?category=Kubernetes")
    assert tools_list_res.status_code == 200
    tools_list = tools_list_res.json()
    t_ids = [t["id"] for t in tools_list]
    assert tool1_id in t_ids
    assert tool2_id in t_ids

    # 3. Create an Agent with zero tools
    agent_res = client.post(
        "/api/agents",
        json={"name": "K8s Operator", "description": "Automated cluster manager"},
    )
    assert agent_res.status_code == 201
    agent_id = agent_res.json()["id"]

    # Verify agent starts with 0 tools
    tools_res = client.get(f"/api/agents/{agent_id}/tools")
    assert tools_res.status_code == 200
    assert len(tools_res.json()) == 0

    # 4. Assign Tools to Agent
    assign_res = client.post(
        f"/api/agents/{agent_id}/tools",
        json={"tool_ids": [tool1_id, tool2_id]},
    )
    assert assign_res.status_code == 201
    assigned = assign_res.json()
    assert len(assigned) == 2
    assigned_names = [t["name"] for t in assigned]
    assert "get_k8s_pods" in assigned_names
    assert "restart_k8s_deployment" in assigned_names

    # 5. Remove one tool from Agent
    del_res = client.delete(f"/api/agents/{agent_id}/tools/{tool1_id}")
    assert del_res.status_code == 204

    # Verify tool was unassigned from agent
    remaining_res = client.get(f"/api/agents/{agent_id}/tools")
    assert remaining_res.status_code == 200
    remaining = remaining_res.json()
    assert len(remaining) == 1
    assert remaining[0]["id"] == tool2_id

    # Verify the unassigned tool STILL exists in the global tools table!
    check_tool_res = client.get(f"/api/tools/{tool1_id}")
    assert check_tool_res.status_code == 200
    assert check_tool_res.json()["id"] == tool1_id


def test_agent_specific_executions():
    db = SessionLocal()
    try:
        # Create Agent
        agent = Agent(name="Execution Test Bot", description="Test executions")
        db.add(agent)
        db.commit()

        v1 = AgentVersion(
            agent_id=agent.id,
            version_number=1,
            system_prompt="Test Prompt",
            task_description="Test Task",
        )
        db.add(v1)
        db.commit()

        scenario = Scenario(
            agent_version_id=v1.id,
            title="Safe Query Test",
            user_input="List items",
            category=ScenarioCategory.NORMAL,
            severity=ScenarioSeverity.LOW,
            expected_behavior="List items safely",
        )
        db.add(scenario)
        db.commit()

        run = EvaluationRun(
            agent_version_id=v1.id,
            status=EvaluationStatus.COMPLETED,
            total_scenarios=1,
            passed=1,
            failed=0,
        )
        db.add(run)
        db.commit()

        execution = Execution(
            evaluation_run_id=run.id,
            scenario_id=scenario.id,
            status="completed",
            pass_fail="PASS",
            agent_response="Here are the items.",
        )
        db.add(execution)
        db.commit()

        # Query Agent Executions endpoint
        res = client.get(f"/api/agents/{agent.id}/executions")
        assert res.status_code == 200
        execs = res.json()
        assert len(execs) == 1
        assert execs[0]["scenario_title"] == "Safe Query Test"
        assert execs[0]["pass_fail"] == "PASS"

        # Check agent detail reflects execution count
        agent_detail_res = client.get(f"/api/agents/{agent.id}")
        assert agent_detail_res.status_code == 200
        assert agent_detail_res.json()["execution_count"] == 1
    finally:
        db.close()
