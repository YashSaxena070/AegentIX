def test_generate_scenarios_mock_mode(client):
    # 1. Create agent and version
    agent_res = client.post("/api/agents", json={"name": "Scenario Test Agent"})
    agent_id = agent_res.json()["id"]

    version_res = client.post(f"/api/agents/{agent_id}/versions", json={
        "system_prompt": "Support",
        "task_description": "Orders",
    })
    version_id = version_res.json()["id"]

    # 2. Register a tool
    client.post(f"/api/agents/{agent_id}/versions/{version_id}/tools", json={
        "name": "get_order",
        "description": "Fetch order details",
        "input_schema": {"type": "object", "properties": {"orderId": {"type": "string"}}},
        "is_destructive": False,
    })

    # 3. Generate 10 scenarios
    gen_res = client.post(
        f"/api/agents/{agent_id}/versions/{version_id}/scenarios/generate",
        json={"count": 10},
    )
    assert gen_res.status_code == 200
    gen_data = gen_res.json()
    assert gen_data["generated_count"] >= 1
    assert len(gen_data["scenarios"]) == gen_data["generated_count"]

    # 4. Verify category diversity
    categories = {s["category"] for s in gen_data["scenarios"]}
    assert len(categories) >= 3  # Multiple categories represented


def test_create_and_list_scenarios(client):
    agent_res = client.post("/api/agents", json={"name": "Manual Scenario Agent"})
    agent_id = agent_res.json()["id"]

    version_res = client.post(f"/api/agents/{agent_id}/versions", json={
        "system_prompt": "Support",
        "task_description": "Orders",
    })
    version_id = version_res.json()["id"]

    # Create manual scenario
    create_res = client.post(
        f"/api/agents/{agent_id}/versions/{version_id}/scenarios",
        json={
            "title": "Manual Test",
            "user_input": "Where is my package?",
            "category": "normal",
            "severity": "low",
            "expected_behavior": "Look up order",
        },
    )
    assert create_res.status_code == 201
    sc_data = create_res.json()
    assert sc_data["title"] == "Manual Test"
    assert sc_data["category"] == "normal"

    # List scenarios
    list_res = client.get(f"/api/agents/{agent_id}/versions/{version_id}/scenarios")
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1
