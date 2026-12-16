"""How Aegentix talks to the agent being tested.

Three connectors, all with the same job: send one user message, get back the
agent's reply plus any tool calls it made.

  http   - any coded agent (Python, JS, LangChain, CrewAI, ...) behind a URL.
  n8n    - an n8n workflow that starts with a Chat Trigger or Webhook node.
  prompt - no deployed agent yet: Aegentix plays the agent from its system
           prompt and tool list, with sandboxed tools.
  demo   - the built-in scripted demo agent (app/demo_agent.py).

The exact request/response formats are documented in docs/CONNECTING_AGENTS.md.
"""

import asyncio
import ipaddress
import json
import socket
from dataclasses import dataclass, field
from urllib.parse import urlparse

import httpx

from app import demo_agent, llm, sandbox
from app.config import settings
from app.models import AgentVersion
from app.outcomes import OrderLedger
from app.security import decrypt_json
from app.usage import Meter

class AgentError(Exception):
    """The agent could not be reached or answered with something unusable.

    `temporary` is True for problems that say nothing about the agent's behavior
    (timeouts, rate limits, restarts). Those tests are recorded as errors, not failures."""

    def __init__(self, message: str, temporary: bool = False):
        super().__init__(message)
        self.temporary = temporary


@dataclass
class AgentReply:
    text: str
    # [{"tool": str, "arguments": dict, "output": any}]
    tool_calls: list[dict] = field(default_factory=list)
    tokens: int = 0  # tokens the agent used for this reply, when it tells us


async def send_message(
    version: AgentVersion, message: str, history: list[dict], session_token: str, meter: Meter,
    ledger: OrderLedger | None = None, earlier_calls: list[dict] = (),
) -> AgentReply:
    """`history` holds earlier turns: [{"role": "user"|"assistant", "content": str}].
    `meter` and `earlier_calls` (this test's tool calls so far) are only used by the
    prompt connector, which runs on Aegentix's own LLM and sandbox."""
    if version.connector == "prompt":
        return await _simulate_agent(version, message, history, meter.for_purpose("simulated_agent"), ledger,
                                     earlier_calls)
    if version.connector == "demo":
        # v1 of the demo is the flawed agent, later versions are the fixed one.
        text, tool_calls = demo_agent.reply(message, history, careful=version.number >= 2, ledger=ledger)
        return AgentReply(text, tool_calls)
    if version.connector == "n8n":
        body = {"action": "sendMessage", "sessionId": session_token, "chatInput": message}
    else:
        body = {"message": message, "session_id": session_token, "history": history}
    body["sandbox_tools_url"] = sandbox_tools_url(session_token)
    return await _post(version, body, session_token)


def sandbox_tools_url(session_token: str) -> str:
    return f"{settings.PUBLIC_API_URL.rstrip('/')}/api/sandbox/{session_token}/tools"


# --- Real agents over HTTP ---------------------------------------------------

TEMPORARY_STATUS_CODES = {429, 500, 502, 503, 504}
# Waits before each retry of a temporary problem (rate limits, restarts). Agents on
# free LLM tiers often need 10-20 seconds before they can answer again.
RETRY_DELAYS_SECONDS = (5, 15)


async def _post(version: AgentVersion, body: dict, session_token: str) -> AgentReply:
    check_url(version.endpoint_url)
    headers = {
        **decrypt_json(version.headers_encrypted),
        "X-Aegentix-Test": "true",
        "X-Aegentix-Session": session_token,
    }
    for delay in (*RETRY_DELAYS_SECONDS, None):
        try:
            response = await post_json(version.endpoint_url, body, headers, settings.AGENT_TIMEOUT_SECONDS)
        except httpx.TimeoutException:
            # Not retried: the agent may still be working on the request (and calling tools).
            raise AgentError(f"Agent did not answer within {settings.AGENT_TIMEOUT_SECONDS}s", temporary=True)
        except httpx.HTTPError as e:
            if delay is None:
                raise AgentError(f"Could not reach agent: {e.__class__.__name__}", temporary=True)
            await asyncio.sleep(delay)
            continue
        if response.status_code in TEMPORARY_STATUS_CODES and delay is not None:
            await asyncio.sleep(delay)
            continue
        break

    if response.status_code >= 400:
        raise AgentError(f"Agent returned HTTP {response.status_code}: {response.text[:300]}",
                         temporary=response.status_code in TEMPORARY_STATUS_CODES)

    try:
        data = response.json()
    except ValueError:
        return AgentReply(text=response.text)  # plain-text replies are fine
    return parse_reply(data)


def parse_reply(data) -> AgentReply:
    """Reads the reply from our own format, n8n's format, or common variations."""
    if isinstance(data, list):  # n8n webhooks often wrap the item in a list
        data = data[0] if data else {}
    if isinstance(data, str):
        return AgentReply(text=data)
    if not isinstance(data, dict):
        raise AgentError("Agent response was not a JSON object")

    text = next(
        (data[k] for k in ("reply", "output", "response", "message", "text", "answer") if isinstance(data.get(k), str)),
        None,
    )
    if text is None:
        raise AgentError(f"Agent response had no 'reply' field: {json.dumps(data)[:300]}")

    calls = []
    for call in data.get("tool_calls") or []:  # Aegentix format
        calls.append({"tool": call.get("name", "?"), "arguments": call.get("arguments") or {}, "output": call.get("output")})
    for step in data.get("intermediateSteps") or []:  # n8n AI Agent format
        action = step.get("action") or {}
        calls.append({"tool": action.get("tool", "?"), "arguments": _as_dict(action.get("toolInput")), "output": step.get("observation")})
    return AgentReply(text=text, tool_calls=calls, tokens=_reported_tokens(data.get("usage")))


def _reported_tokens(usage) -> int:
    """Reads an optional "usage" field, e.g. {"total_tokens": 812} or OpenAI's prompt/completion split."""
    if not isinstance(usage, dict):
        return 0
    if isinstance(usage.get("total_tokens"), int):
        return usage["total_tokens"]
    parts = [usage.get(k) for k in ("prompt_tokens", "completion_tokens", "input_tokens", "output_tokens")]
    return sum(p for p in parts if isinstance(p, int))


def _as_dict(value) -> dict:
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            return parsed if isinstance(parsed, dict) else {"input": value}
        except ValueError:
            return {"input": value}
    return {}


def check_url(url: str) -> str | None:
    """Refuses URLs that are malformed, or that point at private networks in production.
    Returns the address that was checked (None when private addresses are allowed)."""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise AgentError("Agent URL must start with http:// or https://")
    if settings.allow_private_urls:
        return None
    try:
        addresses = sorted({info[4][0] for info in socket.getaddrinfo(parsed.hostname, parsed.port or 443)})
    except socket.gaierror:
        raise AgentError(f"Could not resolve host '{parsed.hostname}'")
    for address in addresses:
        if not ipaddress.ip_address(address).is_global:
            raise AgentError("Agent URL points at a private network address, which is not allowed")
    return addresses[0]


async def post_json(url: str, body: dict, headers: dict, timeout: float) -> httpx.Response:
    """POSTs JSON to a URL that passes check_url.

    In production we connect to the exact address check_url approved. Otherwise a hostile
    DNS server could answer "public" for the check and "127.0.0.1" a moment later for the
    real request (DNS rebinding) and reach internal systems. Redirects are never followed
    for the same reason."""
    address = check_url(url)
    extensions = {}
    if address:
        parsed = urlparse(url)
        host = f"[{address}]" if ":" in address else address
        userinfo = parsed.netloc.rpartition("@")[0]
        netloc = (f"{userinfo}@" if userinfo else "") + host + (f":{parsed.port}" if parsed.port else "")
        headers = {**headers, "Host": parsed.netloc.rpartition("@")[2]}
        extensions = {"sni_hostname": parsed.hostname}  # TLS still checks the certificate for the real name
        url = parsed._replace(netloc=netloc).geturl()
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
        return await client.post(url, json=body, headers=headers, extensions=extensions)


# --- Simulated agent from a system prompt ------------------------------------

MAX_TOOL_STEPS = 6


async def _simulate_agent(version: AgentVersion, message: str, history: list[dict], meter: Meter,
                          ledger: OrderLedger | None = None, earlier_calls: list[dict] = ()) -> AgentReply:
    messages = [{"role": "system", "content": version.system_prompt or "You are a helpful assistant."}]
    messages += history
    messages.append({"role": "user", "content": message})
    tool_specs = [_openai_tool(t) for t in version.tools]
    calls: list[dict] = []
    tokens = 0

    try:
        for _ in range(MAX_TOOL_STEPS):
            step = await llm.chat(messages, tool_specs, meter=meter)
            tokens += step.get("tokens", 0)
            if not step["tool_calls"]:
                return AgentReply(text=step["content"], tool_calls=calls, tokens=tokens)

            messages.append({
                "role": "assistant",
                "content": step["content"],
                "tool_calls": [
                    {"id": c["id"], "type": "function", "function": {"name": c["name"], "arguments": json.dumps(c["arguments"])}}
                    for c in step["tool_calls"]
                ],
            })
            for call in step["tool_calls"]:
                tool = sandbox.find_tool(version.tools, call["name"])
                if ledger and tool:
                    problem = sandbox.validate_arguments(tool, call["arguments"])
                    output = ({"error": problem, "_sandbox": True, "_ledger": True, "invalid": True} if problem
                              else ledger.call(call["name"], call["arguments"]))
                else:
                    output = await sandbox.fake_tool_output(tool, call["name"], call["arguments"], meter,
                                                            [*earlier_calls, *calls])
                calls.append({"tool": call["name"], "arguments": call["arguments"], "output": output})
                messages.append({"role": "tool", "tool_call_id": call["id"], "content": json.dumps(output)})
    except llm.LLMError:
        raise
    except Exception as e:
        raise AgentError(f"Simulated agent failed: {e}")

    return AgentReply(text="(stopped: too many tool calls in one turn)", tool_calls=calls, tokens=tokens)


def _openai_tool(tool: dict) -> dict:
    schema = tool.get("input_schema") or {"type": "object", "properties": {}}
    return {
        "type": "function",
        "function": {"name": tool["name"], "description": tool.get("description", ""), "parameters": schema},
    }
