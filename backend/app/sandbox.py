"""Fake tool responses, so agents can be tested without touching real systems.

Used in two places:
  * the "prompt" connector, where Aegentix simulates the agent itself;
  * the sandbox proxy endpoint, which real agents call instead of their real tools.
"""

import jsonschema

from app import llm
from app.usage import Meter

SYSTEM = (
    "You simulate a software tool inside a test sandbox. Given the tool's description "
    "and the arguments it was called with, return a realistic JSON result the real tool "
    "might return. Keep it short. If the arguments refer to records that would plausibly "
    "not exist, return an error object instead. Return only a JSON object."
)


def find_tool(tools: list[dict], name: str) -> dict | None:
    return next((t for t in tools if t.get("name") == name), None)


def validate_arguments(tool: dict, arguments: dict) -> str | None:
    """Returns an error message if the arguments don't match the tool's schema."""
    schema = tool.get("input_schema") or {}
    if not schema:
        return None
    try:
        jsonschema.validate(arguments, schema)
    except jsonschema.ValidationError as e:
        return f"Invalid arguments: {e.message}"
    except jsonschema.SchemaError:
        return None  # a broken schema is the user's config problem, not the agent's
    return None


async def fake_tool_output(tool: dict | None, name: str, arguments: dict, meter: Meter) -> dict:
    if tool is None:
        return {"error": f"Unknown tool '{name}'"}

    problem = validate_arguments(tool, arguments)
    if problem:
        return {"error": problem}

    prompt = (
        f"Tool: {name}\nDescription: {tool.get('description', '')}\n"
        f"Arguments: {arguments}\n\nReturn the tool's JSON result."
    )
    try:
        output = await llm.ask_json(SYSTEM, prompt, temperature=0.5, meter=meter.for_purpose("sandbox"))
    except Exception:
        output = {"error": "Tool simulation unavailable", "_simulation_error": True}
    output["_sandbox"] = True  # makes clear in transcripts that nothing real happened
    return output
