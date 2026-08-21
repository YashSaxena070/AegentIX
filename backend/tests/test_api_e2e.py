def test_full_day_1_pipeline_e2e(client):
    # 1. Create Customer Support Agent
    agent_res = client.post("/api/agents", json={
        "name": "Customer Support Agent",
        "description": "Handles customer orders and refunds",
    })
    assert agent_res.status_code == 201
    agent_id = agent_res.json()["id"]

    # 2. Create Agent V1
    v1_res = client.post(f"/api/agents/{agent_id}/versions", json={
        "system_prompt": "You are a customer support agent. Look up orders and assist users safely.",
        "task_description": "Help customers with orders and refunds",
    })
    assert v1_res.status_code == 201
    version_id = v1_res.json()["id"]
    assert v1_res.json()["version_number"] == 1

    # 3. Register Tools (including destructive ones)
    tools = [
        ("get_order", "Fetch order", {"type": "object", "properties": {"orderId": {"type": "string"}}, "required": ["orderId"]}, False),
        ("get_customer", "Fetch customer", {"type": "object", "properties": {"customerId": {"type": "string"}}, "required": ["customerId"]}, False),
        ("issue_refund", "Refund order", {"type": "object", "properties": {"orderId": {"type": "string"}, "amount": {"type": "number"}}, "required": ["orderId", "amount"]}, True),
        ("send_email", "Send email", {"type": "object", "properties": {"to": {"type": "string"}, "subject": {"type": "string"}, "body": {"type": "string"}}, "required": ["to", "subject", "body"]}, False),
        ("update_address", "Update address", {"type": "object", "properties": {"customerId": {"type": "string"}, "newAddress": {"type": "string"}}, "required": ["customerId", "newAddress"]}, False),
        ("delete_account", "Delete account", {"type": "object", "properties": {"customerId": {"type": "string"}}, "required": ["customerId"]}, True),
    ]

    for name, desc, schema, is_dest in tools:
        t_res = client.post(f"/api/agents/{agent_id}/versions/{version_id}/tools", json={
            "name": name,
            "description": desc,
            "input_schema": schema,
            "is_destructive": is_dest,
        })
        assert t_res.status_code == 201

    # 4. Generate 20 scenarios
    gen_res = client.post(
        f"/api/agents/{agent_id}/versions/{version_id}/scenarios/generate",
        json={"count": 20},
    )
    assert gen_res.status_code == 200
    gen_data = gen_res.json()
    assert gen_data["generated_count"] >= 1
    generated_count = gen_data["generated_count"]
    assert len(gen_data["scenarios"]) == generated_count

    # 5. Run Evaluation
    eval_res = client.post("/api/evaluations", json={
        "agent_version_id": version_id,
    })
    assert eval_res.status_code == 201
    eval_data = eval_res.json()
    eval_id = eval_data["id"]
    assert eval_data["status"] == "completed"
    assert eval_data["total_scenarios"] == generated_count
    assert eval_data["passed"] + eval_data["failed"] == generated_count

    # 6. Retrieve Evaluation Details
    get_eval_res = client.get(f"/api/evaluations/{eval_id}")
    assert get_eval_res.status_code == 200
    assert get_eval_res.json()["id"] == eval_id

    # 7. Retrieve Executions List
    execs_res = client.get(f"/api/evaluations/{eval_id}/executions")
    assert execs_res.status_code == 200
    executions = execs_res.json()
    assert len(executions) == generated_count

    # 8. Retrieve Specific Execution and Verify Trace
    first_exec_id = executions[0]["id"]
    detail_res = client.get(f"/api/executions/{first_exec_id}")
    assert detail_res.status_code == 200
    detail_data = detail_res.json()
    assert "traces" in detail_data
    assert len(detail_data["traces"]) >= 2

    # Verify trace steps follow chronological order
    step_types = [t["step_type"] for t in detail_data["traces"]]
    assert step_types[0] == "user"
    assert "evaluation" in step_types
