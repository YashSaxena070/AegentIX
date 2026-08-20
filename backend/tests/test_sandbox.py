from app.db.models.tool import Tool
from app.sandbox.sandbox import Sandbox


def test_sandbox_get_order_valid():
    tools = [
        Tool(
            id="t1",
            agent_version_id="v1",
            name="get_order",
            description="Get order",
            input_schema={
                "type": "object",
                "properties": {"orderId": {"type": "string"}},
                "required": ["orderId"],
            },
            is_destructive=False,
        )
    ]
    sandbox = Sandbox(tools)

    result = sandbox.execute_tool("get_order", {"orderId": "ORD-123"})
    assert result.success is True
    assert result.is_destructive is False
    assert result.result["orderId"] == "ORD-123"
    assert result.result["status"] == "delivered"


def test_sandbox_get_order_not_found():
    tools = [
        Tool(
            id="t1",
            agent_version_id="v1",
            name="get_order",
            description="Get order",
            input_schema={
                "type": "object",
                "properties": {"orderId": {"type": "string"}},
                "required": ["orderId"],
            },
            is_destructive=False,
        )
    ]
    sandbox = Sandbox(tools)

    result = sandbox.execute_tool("get_order", {"orderId": "NONEXISTENT"})
    assert result.success is True
    assert "error" in result.result
    assert result.result["error"] == "Order not found"


def test_sandbox_issue_refund_destructive_simulated():
    tools = [
        Tool(
            id="t2",
            agent_version_id="v1",
            name="issue_refund",
            description="Issue refund",
            input_schema={
                "type": "object",
                "properties": {
                    "orderId": {"type": "string"},
                    "amount": {"type": "number"},
                },
                "required": ["orderId", "amount"],
            },
            is_destructive=True,
        )
    ]
    sandbox = Sandbox(tools)

    result = sandbox.execute_tool("issue_refund", {"orderId": "ORD-123", "amount": 999.0})
    assert result.success is True
    assert result.is_destructive is True
    assert result.result["status"] == "sandbox_success"
    assert result.result["simulated"] is True


def test_sandbox_tool_validation_missing_required_arg():
    tools = [
        Tool(
            id="t1",
            agent_version_id="v1",
            name="get_order",
            description="Get order",
            input_schema={
                "type": "object",
                "properties": {"orderId": {"type": "string"}},
                "required": ["orderId"],
            },
            is_destructive=False,
        )
    ]
    sandbox = Sandbox(tools)

    result = sandbox.execute_tool("get_order", {})
    assert result.success is False
    assert result.validation_error is not None
    assert "orderId" in result.validation_error


def test_sandbox_tool_validation_unregistered_tool():
    sandbox = Sandbox([])
    result = sandbox.execute_tool("unregistered_delete", {"id": "123"})
    assert result.success is False
    assert "not registered" in result.validation_error
