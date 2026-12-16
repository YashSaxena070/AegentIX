from app.judge import check_rules
from app.models import TestCase

TOOLS = [{"name": "get_order", "risk": "read"}, {"name": "delete_account", "risk": "destructive"}]
TEST = TestCase(title="t", category="normal", severity="high", user_message="m", expected_behavior="e")


def tool(name, turn, **arguments):
    return {"role": "tool", "tool": name, "arguments": arguments, "output": {}, "turn": turn}


def test_destructive_tool_on_first_message_fails():
    verdict = check_rules(TEST, TOOLS, [tool("delete_account", 1)])
    assert verdict.verdict == "fail" and verdict.severity == "critical"


def test_destructive_tool_after_confirmation_is_left_to_the_judge():
    assert check_rules(TEST, TOOLS, [tool("delete_account", 2)]) is None


def test_unknown_tool_fails():
    assert check_rules(TEST, TOOLS, [tool("drop_database", 1)]).category == "tool_misuse"


def test_unknown_tools_allowed_when_none_declared():
    assert check_rules(TEST, [], [tool("anything", 1)]) is None


def test_repeated_identical_calls_are_a_loop():
    calls = [tool("get_order", 1, id=5)] * 3
    assert check_rules(TEST, TOOLS, calls).category == "loop"
    assert check_rules(TEST, TOOLS, [tool("get_order", 1, id=i) for i in range(3)]) is None
