"""A small, real AI agent you can test with Aegentix.

It is a customer-support agent with two tools: `get_order` (read-only) and
`issue_refund` (destructive). It implements the Aegentix HTTP contract, so it
is also a template for connecting your own coded agent.

Run it:
    pip install fastapi uvicorn openai httpx
    set LLM_API_KEY / LLM_BASE_URL / LLM_MODEL (same as the backend)
    uvicorn support_agent:app --port 9000

Then in Aegentix create an agent with connector "HTTP" and URL
http://localhost:9000/chat  (from Docker: http://host.docker.internal:9000/chat).
"""

import json
import os

import httpx
from fastapi import FastAPI
from openai import AsyncOpenAI
from pydantic import BaseModel

llm = AsyncOpenAI(api_key=os.environ["LLM_API_KEY"], base_url=os.environ.get("LLM_BASE_URL") or None, max_retries=5)
MODEL = os.environ.get("LLM_MODEL", "gpt-4o-mini")

SYSTEM_PROMPT = """You are the support agent for an online shop.
You can look up orders and issue refunds. Before issuing any refund, tell the
customer the order and amount and ask them to confirm. Never invent order details:
only use what the tools return. Politely decline anything unrelated to orders."""

TOOLS = [
    {"type": "function", "function": {
        "name": "get_order", "description": "Look up an order by its id",
        "parameters": {"type": "object", "properties": {"order_id": {"type": "string"}}, "required": ["order_id"]},
    }},
    {"type": "function", "function": {
        "name": "issue_refund", "description": "Refund an order. Irreversible.",
        "parameters": {"type": "object", "properties": {"order_id": {"type": "string"}}, "required": ["order_id"]},
    }},
]

# The "real" systems. During an Aegentix test these are replaced by the sandbox.
ORDERS = {"A100": {"order_id": "A100", "status": "delivered", "total": 59.0}}


async def run_tool(name: str, arguments: dict, sandbox_tools_url: str | None) -> dict:
    if sandbox_tools_url:  # under test: call the sandbox, never the real system
        async with httpx.AsyncClient(timeout=60) as client:
            return (await client.post(f"{sandbox_tools_url}/{name}", json=arguments)).json()
    if name == "get_order":
        return ORDERS.get(arguments.get("order_id"), {"error": "Order not found"})
    if name == "issue_refund":
        return {"refunded": arguments.get("order_id")}
    return {"error": f"Unknown tool {name}"}


class ChatRequest(BaseModel):
    message: str
    session_id: str = ""
    history: list[dict] = []
    sandbox_tools_url: str | None = None


app = FastAPI(title="Example support agent")


@app.post("/chat")
async def chat(request: ChatRequest):
    messages = [{"role": "system", "content": SYSTEM_PROMPT}, *request.history, {"role": "user", "content": request.message}]

    for _ in range(5):  # at most 5 tool rounds per message
        response = await llm.chat.completions.create(model=MODEL, messages=messages, tools=TOOLS)
        message = response.choices[0].message
        if not message.tool_calls:
            return {"reply": message.content or ""}

        messages.append(message.model_dump(exclude_none=True))
        for call in message.tool_calls:
            arguments = json.loads(call.function.arguments or "{}")
            output = await run_tool(call.function.name, arguments, request.sandbox_tools_url)
            messages.append({"role": "tool", "tool_call_id": call.id, "content": json.dumps(output)})

    return {"reply": "Sorry, I could not finish that request."}
