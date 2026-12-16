"""The one place that talks to the LLM (any OpenAI-compatible API).

Other modules call `llm.ask_json(...)` or `llm.chat(...)` and pass a `Meter`
saying who the call is for. Every call is metered, cached and budgeted by
app/usage.py. Tests replace these two functions with fakes, so nothing else
needs to know about the provider.
"""

import asyncio
import json
import math

from openai import APIError, AsyncOpenAI, RateLimitError

from app import usage
from app.config import settings
from app.usage import Meter


class LLMError(Exception):
    pass


class BudgetExceeded(LLMError):
    """The user's daily token budget is used up."""


class BadJSON(LLMError):
    """The provider's JSON mode could not produce valid JSON (e.g. Groq's json_validate_failed)."""


_client: AsyncOpenAI | None = None


def _get_client() -> AsyncOpenAI:
    global _client
    if not settings.LLM_API_KEY:
        raise LLMError("LLM_API_KEY is not set. Add it to backend/.env.")
    if _client is None:
        _client = AsyncOpenAI(
            api_key=settings.LLM_API_KEY,
            base_url=settings.LLM_BASE_URL or None,
            timeout=90,
            max_retries=2,
        )
    return _client


RATE_LIMIT_WAIT_SECONDS = 20
RATE_LIMIT_ATTEMPTS = 4
# If the provider asks us to wait longer than this, its limit is used up for now (often a
# daily limit on free plans). Waiting would only stall the run, so we stop with a clear message.
MAX_RATE_LIMIT_WAIT_SECONDS = 60


def retry_after_seconds(error: RateLimitError) -> float:
    """How long the provider asks us to wait, from its Retry-After header (0 if it doesn't say)."""
    try:
        return float(error.response.headers.get("retry-after", 0))
    except (AttributeError, TypeError, ValueError):
        return 0


async def _complete(meter: Meter, use_cache: bool = True, **request) -> dict:
    """Calls the model, or answers from the cache when the exact same request was made recently.

    Returns {"content": str, "tool_calls": [{"id", "name", "arguments"(str)}]}.
    """
    key = usage.cache_key(meter.user_id, request)
    if use_cache and meter.use_cache and (hit := usage.cache_get(key)):
        usage.record(meter, hit["prompt_tokens"], hit["completion_tokens"], cached=True)
        return hit

    try:
        usage.check_budget(meter.user_id)
    except usage.LimitReached as e:
        raise BudgetExceeded(str(e))

    for attempt in range(1, RATE_LIMIT_ATTEMPTS + 1):
        await usage.wait_for_request_slot()
        try:
            response = await _get_client().chat.completions.create(model=settings.LLM_MODEL, **request)
            break
        except RateLimitError as e:
            wait = retry_after_seconds(e)
            if wait > MAX_RATE_LIMIT_WAIT_SECONDS:
                raise LLMError(
                    f"The LLM provider's usage limit is used up and it asks to wait {math.ceil(wait / 60)} min. "
                    "Free plans often have a daily limit. Run again later or raise your provider plan's limits."
                )
            if attempt == RATE_LIMIT_ATTEMPTS:
                raise LLMError(
                    "The LLM provider's rate limit was reached. Run again later, lower PARALLEL_TESTS "
                    "or LLM_REQUESTS_PER_MINUTE, or raise your provider plan's limits."
                )
            await asyncio.sleep(max(wait, RATE_LIMIT_WAIT_SECONDS))
        except APIError as e:
            if getattr(e, "code", None) == "json_validate_failed":
                raise BadJSON("The model did not return valid JSON.")
            raise LLMError(f"LLM provider error: {str(e)[:200]}")

    message = response.choices[0].message
    answer = {
        "content": message.content or "",
        "tool_calls": [
            {"id": c.id, "name": c.function.name, "arguments": c.function.arguments or "{}"}
            for c in message.tool_calls or []
        ],
        "prompt_tokens": response.usage.prompt_tokens if response.usage else 0,
        "completion_tokens": response.usage.completion_tokens if response.usage else 0,
    }
    usage.record(meter, answer["prompt_tokens"], answer["completion_tokens"], cached=False)
    usage.cache_put(key, answer)
    return answer


async def ask_json(system: str, prompt: str, temperature: float = 0.2, *, meter: Meter) -> dict:
    """Asks the model a question and returns its answer as a JSON object.

    If the answer is not valid JSON, asks once more without the cache and without the
    provider's JSON mode, which some providers reject for some models."""
    for attempt in range(2):
        request = {
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
            "temperature": temperature,
        }
        if attempt == 0:
            request["response_format"] = {"type": "json_object"}
        try:
            answer = await _complete(meter, use_cache=attempt == 0, **request)
        except BadJSON:
            continue
        parsed = parse_json_object(answer["content"])
        if parsed is not None:
            return parsed
    raise LLMError("The model did not return valid JSON.")


def parse_json_object(text: str) -> dict | None:
    """Reads a JSON object, also when the model wrapped it in text or a ```json block."""
    for candidate in (text, text[text.find("{"): text.rfind("}") + 1]):
        try:
            parsed = json.loads(candidate)
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict):
            return parsed
    return None


async def chat(messages: list[dict], tools: list[dict] | None = None, *, meter: Meter) -> dict:
    """One chat step with optional tool calling.

    Returns {"content": str, "tool_calls": [{"id", "name", "arguments": dict}], "tokens": int}.
    """
    answer = await _complete(meter, messages=messages, tools=tools or None, temperature=0.2)
    calls = []
    for call in answer["tool_calls"]:
        try:
            arguments = json.loads(call["arguments"])
        except json.JSONDecodeError:
            arguments = {"_raw": call["arguments"]}
        calls.append({"id": call["id"], "name": call["name"], "arguments": arguments})
    tokens = answer["prompt_tokens"] + answer["completion_tokens"]
    return {"content": answer["content"], "tool_calls": calls, "tokens": tokens}
