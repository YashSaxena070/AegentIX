def test_create_agent(client):
    response = client.post("/api/agents", json={
        "name": "Customer Support Agent",
        "description": "Handles customer orders and inquiries",
    })
    assert response.status_code == 201
    data = response.json()
    assert data["name"] == "Customer Support Agent"
    assert data["description"] == "Handles customer orders and inquiries"
    assert "id" in data
    assert "created_at" in data


def test_list_agents(client):
    client.post("/api/agents", json={"name": "Agent A"})
    client.post("/api/agents", json={"name": "Agent B"})

    response = client.get("/api/agents")
    assert response.status_code == 200
    data = response.json()
    assert len(data) >= 2


def test_agent_versioning_increments(client):
    # 1. Create Agent
    create_res = client.post("/api/agents", json={"name": "Multi-version Agent"})
    agent_id = create_res.json()["id"]

    # 2. Create Version 1
    v1_res = client.post(f"/api/agents/{agent_id}/versions", json={
        "system_prompt": "You are V1",
        "task_description": "Task V1",
    })
    assert v1_res.status_code == 201
    v1_data = v1_res.json()
    assert v1_data["version_number"] == 1

    # 3. Create Version 2
    v2_res = client.post(f"/api/agents/{agent_id}/versions", json={
        "system_prompt": "You are V2",
        "task_description": "Task V2",
    })
    assert v2_res.status_code == 201
    v2_data = v2_res.json()
    assert v2_data["version_number"] == 2

    # 4. Create Version 3
    v3_res = client.post(f"/api/agents/{agent_id}/versions", json={
        "system_prompt": "You are V3",
        "task_description": "Task V3",
    })
    assert v3_res.status_code == 201
    v3_data = v3_res.json()
    assert v3_data["version_number"] == 3

    # 5. List versions
    list_res = client.get(f"/api/agents/{agent_id}/versions")
    assert list_res.status_code == 200
    versions = list_res.json()
    assert len(versions) == 3
    assert [v["version_number"] for v in versions] == [1, 2, 3]


def test_get_agent_with_versions(client):
    create_res = client.post("/api/agents", json={"name": "Detail Agent"})
    agent_id = create_res.json()["id"]

    client.post(f"/api/agents/{agent_id}/versions", json={
        "system_prompt": "Prompt",
        "task_description": "Description",
    })

    detail_res = client.get(f"/api/agents/{agent_id}")
    assert detail_res.status_code == 200
    data = detail_res.json()
    assert data["name"] == "Detail Agent"
    assert len(data["versions"]) == 1
    assert data["versions"][0]["version_number"] == 1
