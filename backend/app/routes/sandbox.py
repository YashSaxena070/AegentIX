"""The sandbox tool proxy.

During a test, Aegentix sends the agent a `sandbox_tools_url`. If the agent points
its tools at  POST {sandbox_tools_url}/{tool_name}  (JSON body = the tool's
arguments) instead of the real system, then:
  * nothing real happens (no refund is issued, no record is deleted);
  * the agent gets back a realistic fake result;
  * the call is recorded and shown in the test's transcript.

The URL contains a secret per-test token, so no login is needed. The token only
works while that test is running.
"""

import json

from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy.orm import Session

from app import sandbox
from app.db import get_db
from app.models import Result, SandboxCall
from app.outcomes import OrderLedger
from app.usage import Meter

router = APIRouter(prefix="/sandbox", tags=["Sandbox"])

# A real test makes a handful of tool calls. These caps stop a broken or hostile agent
# (or anyone who got hold of a session link) from running up LLM costs.
MAX_CALLS_PER_TEST = 30
MAX_ARGUMENTS_CHARS = 10_000


@router.post("/{session_token}/tools/{tool_name}")
async def call_tool(session_token: str, tool_name: str, arguments: dict = Body(default_factory=dict), db: Session = Depends(get_db)):
    result = db.query(Result).filter_by(session_token=session_token).with_for_update().first()
    if not result or result.verdict != "pending" or result.run.status != "running":
        raise HTTPException(404, "Unknown or finished test session")

    if len(json.dumps(arguments)) > MAX_ARGUMENTS_CHARS:
        raise HTTPException(413, "Tool arguments are too large")
    if db.query(SandboxCall).filter_by(session_token=session_token).count() >= MAX_CALLS_PER_TEST:
        raise HTTPException(429, f"This test already made {MAX_CALLS_PER_TEST} sandbox calls")

    run = result.run
    meter = Meter(run.version.agent.owner_id, "sandbox", run.agent_id, run.id, result.id, run.use_cache)
    tools = run.version.tools
    tool = sandbox.find_tool(tools, tool_name)
    scenario = result.definition.scenario
    previous = db.query(SandboxCall).filter_by(session_token=session_token).order_by(SandboxCall.created_at).all()
    if scenario and tool:
        problem = sandbox.validate_arguments(tool, arguments)
        output = ({"error": problem, "_sandbox": True, "_ledger": True, "invalid": True} if problem else
                  OrderLedger.restore(scenario, previous).call(tool_name, arguments))
    else:
        earlier = [{"tool": c.tool, "arguments": c.arguments, "output": c.output} for c in previous]
        output = await sandbox.fake_tool_output(tool, tool_name, arguments, meter, earlier)
    db.add(SandboxCall(session_token=session_token, tool=tool_name, arguments=arguments, output=output))
    db.commit()
    return output
