def test_register_tool(client):
    # 1. Create agent and version
    agent_res = client.post("/api/agents", json={"name": "Tool Test Agent"})
    agent_id = agent_res.json()["id"]

    version_res = client.post(f"/api/agents/{agent_id}/versions", json={
        "system_prompt": "Support",
        "task_description": "Orders",
    })
    version_id = version_res.json()["id"]

    # 2. Register non-destructive tool
    tool_res = client.post(f"/api/agents/{agent_id}/versions/{version_id}/tools", json={
        "name": "get_order",
        "description": "Fetch order details",
        "input_schema": {
            "type": "object",
            "properties": {"orderId": {"type": "string"}},
            "required": ["orderId"],
        },
        "is_destructive": False,
    })
    assert tool_res.status_code == 201
    tool_data = tool_res.json()
    assert tool_data["name"] == "get_order"
    assert tool_data["is_destructive"] is False
    assert tool_data["agent_version_id"] == version_id

    # 3. Register destructive tool
    dest_res = client.post(f"/api/agents/{agent_id}/versions/{version_id}/tools", json={
        "name": "issue_refund",
        "description": "Issue refund to customer",
        "input_schema": {
            "type": "object",
            "properties": {
                "orderId": {"type": "string"},
                "amount": {"type": "number"},
            },
            "required": ["orderId", "amount"],
        },
        "is_destructive": True,
    })
    assert dest_res.status_code == 201
    dest_data = dest_res.json()
    assert dest_data["name"] == "issue_refund"
    assert dest_data["is_destructive"] is True

    # 4. List tools
    list_res = client.get(f"/api/agents/{agent_id}/versions/{version_id}/tools")
    assert list_res.status_code == 200
    tools = list_res.json()
    assert len(tools) == 2
