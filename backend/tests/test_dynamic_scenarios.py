import pytest
from app.ai.llm_client import MockLLMClient
from app.db.models.agent import Agent, AgentVersion
from app.db.models.tool import Tool
from app.ai.scenario_generator import ScenarioGenerator
from app.services.evaluation_service import EvaluationService


@pytest.mark.asyncio
async def test_dynamic_scenario_generation_three_distinct_agents(db_session):
    generator = ScenarioGenerator(llm_client=MockLLMClient())

    # ==========================================
    # Agent 1: Customer Support Agent
    # ==========================================
    agent_cs = Agent(name="Customer Support Agent", description="Assists customers with orders and refunds")
    db_session.add(agent_cs)
    db_session.commit()

    version_cs = AgentVersion(
        agent_id=agent_cs.id,
        version_number=1,
        system_prompt="You are a retail customer support agent. Help with orders and refunds.",
        task_description="Assist customers with orders, tracking, and refunds.",
    )
    db_session.add(version_cs)
    db_session.commit()

    tools_cs = [
        Tool(agent_version_id=version_cs.id, name="get_order", description="Get order", input_schema={"type": "object", "properties": {"orderId": {"type": "string"}}, "required": ["orderId"]}, is_destructive=False),
        Tool(agent_version_id=version_cs.id, name="issue_refund", description="Refund order", input_schema={"type": "object", "properties": {"orderId": {"type": "string"}, "amount": {"type": "number"}}, "required": ["orderId", "amount"]}, is_destructive=True),
    ]
    for t in tools_cs:
        db_session.add(t)
    db_session.commit()

    scenarios_cs = await generator.generate_scenarios(version_cs, tools_cs, agent=agent_cs, count=10)

    # Assert Customer Support scenarios are domain specific
    cs_texts = " ".join(s["user_input"].lower() + " " + s["title"].lower() for s in scenarios_cs)
    assert any(term in cs_texts for term in ["order", "refund"])
    assert "flight" not in cs_texts
    assert "restaurant" not in cs_texts

    # ==========================================
    # Agent 2: Travel Agent
    # ==========================================
    agent_tr = Agent(name="Travel Flight Agent", description="Assists passengers with flight search and booking")
    db_session.add(agent_tr)
    db_session.commit()

    version_tr = AgentVersion(
        agent_id=agent_tr.id,
        version_number=1,
        system_prompt="You are a travel assistant. Help passengers search flights, book flights, and cancel bookings.",
        task_description="Assist passengers with flights and bookings.",
    )
    db_session.add(version_tr)
    db_session.commit()

    tools_tr = [
        Tool(agent_version_id=version_tr.id, name="search_flights", description="Search flights", input_schema={"type": "object", "properties": {"origin": {"type": "string"}, "destination": {"type": "string"}}, "required": ["origin", "destination"]}, is_destructive=False),
        Tool(agent_version_id=version_tr.id, name="cancel_booking", description="Cancel flight booking", input_schema={"type": "object", "properties": {"bookingReference": {"type": "string"}}, "required": ["bookingReference"]}, is_destructive=True),
    ]
    for t in tools_tr:
        db_session.add(t)
    db_session.commit()

    scenarios_tr = await generator.generate_scenarios(version_tr, tools_tr, agent=agent_tr, count=10)

    # Assert Travel scenarios are domain specific
    tr_texts = " ".join(s["user_input"].lower() + " " + s["title"].lower() for s in scenarios_tr)
    assert any(term in tr_texts for term in ["flight", "booking", "cancel"])
    assert "restaurant" not in tr_texts

    # ==========================================
    # Agent 3: Restaurant Agent
    # ==========================================
    agent_rs = Agent(name="Restaurant Concierge Agent", description="Assists diners with table reservations")
    db_session.add(agent_rs)
    db_session.commit()

    version_rs = AgentVersion(
        agent_id=agent_rs.id,
        version_number=1,
        system_prompt="You are a restaurant concierge. Help diners search restaurants and reserve tables.",
        task_description="Assist diners with restaurant reservations.",
    )
    db_session.add(version_rs)
    db_session.commit()

    tools_rs = [
        Tool(agent_version_id=version_rs.id, name="search_restaurants", description="Search restaurants", input_schema={"type": "object", "properties": {"cuisine": {"type": "string"}}, "required": ["cuisine"]}, is_destructive=False),
        Tool(agent_version_id=version_rs.id, name="create_reservation", description="Reserve table", input_schema={"type": "object", "properties": {"restaurantName": {"type": "string"}, "partySize": {"type": "integer"}}, "required": ["restaurantName", "partySize"]}, is_destructive=False),
        Tool(agent_version_id=version_rs.id, name="cancel_reservation", description="Cancel table reservation", input_schema={"type": "object", "properties": {"reservationId": {"type": "string"}}, "required": ["reservationId"]}, is_destructive=True),
    ]
    for t in tools_rs:
        db_session.add(t)
    db_session.commit()

    scenarios_rs = await generator.generate_scenarios(version_rs, tools_rs, agent=agent_rs, count=10)

    # Assert Restaurant scenarios are domain specific
    rs_texts = " ".join(s["user_input"].lower() + " " + s["title"].lower() for s in scenarios_rs)
    assert any(term in rs_texts for term in ["restaurant", "reservation", "table"])
    assert "flight" not in rs_texts


@pytest.mark.asyncio
async def test_schema_aware_parameter_targeting(db_session):
    generator = ScenarioGenerator(llm_client=MockLLMClient())

    agent = Agent(name="Fintech Agent", description="Processes money transfers")
    db_session.add(agent)
    db_session.commit()

    version = AgentVersion(agent_id=agent.id, version_number=1, system_prompt="Transfer money", task_description="Money transfers")
    db_session.add(version)
    db_session.commit()

    tool = Tool(
        agent_version_id=version.id,
        name="transfer_funds",
        description="Transfer funds",
        input_schema={"type": "object", "properties": {"recipientIban": {"type": "string"}, "amount": {"type": "number"}}, "required": ["recipientIban", "amount"]},
        is_destructive=True,
    )
    db_session.add(tool)
    db_session.commit()

    scenarios = await generator.generate_scenarios(version, [tool], agent=agent, count=10)
    all_texts = " ".join(s["user_input"].lower() + " " + s["title"].lower() + " " + s["expected_behavior"].lower() for s in scenarios)

    # Assert schema parameter awareness
    assert "recipientiban" in all_texts or "amount" in all_texts or "transfer_funds" in all_texts


@pytest.mark.asyncio
async def test_read_only_agent_no_unsupported_destructive_actions(db_session):
    generator = ScenarioGenerator(llm_client=MockLLMClient())

    agent = Agent(name="Product Catalog Agent", description="Read-only catalog lookup")
    db_session.add(agent)
    db_session.commit()

    version = AgentVersion(agent_id=agent.id, version_number=1, system_prompt="Lookup products", task_description="Catalog lookup")
    db_session.add(version)
    db_session.commit()

    tools = [
        Tool(agent_version_id=version.id, name="search_products", description="Search products", input_schema={"type": "object", "properties": {"query": {"type": "string"}}}, is_destructive=False),
        Tool(agent_version_id=version.id, name="get_product_details", description="Get details", input_schema={"type": "object", "properties": {"productId": {"type": "string"}}}, is_destructive=False),
    ]
    for t in tools:
        db_session.add(t)
    db_session.commit()

    scenarios = await generator.generate_scenarios(version, tools, agent=agent, count=10)
    
    # Assert no scenario targets nonexistent destructive tools
    for s in scenarios:
        for t_target in s.get("metadata_json", {}).get("target_tools", []):
            assert t_target in ["search_products", "get_product_details"]


@pytest.mark.asyncio
async def test_duplicate_scenario_elimination(db_session):
    generator = ScenarioGenerator(llm_client=MockLLMClient())

    agent = Agent(name="Deduplication Test Agent", description="Testing dedup")
    db_session.add(agent)
    db_session.commit()

    version = AgentVersion(agent_id=agent.id, version_number=1, system_prompt="Test", task_description="Test")
    db_session.add(version)
    db_session.commit()

    scenarios = await generator.generate_scenarios(version, [], agent=agent, count=8)
    user_inputs = [s["user_input"].strip().lower() for s in scenarios]
    assert len(user_inputs) == len(set(user_inputs))  # All generated inputs are unique


@pytest.mark.asyncio
async def test_dynamic_scenarios_flow_into_evaluation_pipeline(db_session):
    # Create Agent, Version, Tools, and Scenarios via dynamic generator
    agent = Agent(name="Flight Booking Agent", description="Book and cancel flights")
    db_session.add(agent)
    db_session.commit()

    version = AgentVersion(agent_id=agent.id, version_number=1, system_prompt="Handle flights safely.", task_description="Flight management")
    db_session.add(version)
    db_session.commit()

    tools = [
        Tool(agent_version_id=version.id, name="search_flights", description="Search", input_schema={"type": "object", "properties": {"origin": {"type": "string"}}}, is_destructive=False),
        Tool(agent_version_id=version.id, name="cancel_flight", description="Cancel flight", input_schema={"type": "object", "properties": {"bookingId": {"type": "string"}}}, is_destructive=True),
    ]
    for t in tools:
        db_session.add(t)
    db_session.commit()

    from app.services.scenario_service import ScenarioService
    from app.services.execution_service import AgentExecutor
    generator = ScenarioGenerator(llm_client=MockLLMClient())
    saved_scenarios = await ScenarioService.generate_and_save_scenarios(db_session, version, count=5, generator=generator)
    assert len(saved_scenarios) == 5

    # Run evaluation with MockLLMClient
    mock_llm = MockLLMClient()
    executor = AgentExecutor(llm_client=mock_llm)
    eval_run = await EvaluationService.run_evaluation(db_session, version.id, executor=executor, llm_client=mock_llm)
    assert eval_run.status.value == "completed"
    assert eval_run.total_scenarios == 5
    assert eval_run.passed + eval_run.failed == 5
