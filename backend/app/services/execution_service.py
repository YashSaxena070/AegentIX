import json
from typing import Any, Optional
from app.ai.llm_client import BaseLLMClient, get_llm_client
from app.ai.prompts import AGENT_DECISION_SYSTEM_PROMPT
from app.core.logging import logger, log_event
from app.db.models.agent import AgentVersion
from app.db.models.scenario import Scenario
from app.db.models.tool import Tool
from app.db.models.trace import StepType
from app.sandbox.sandbox import Sandbox


class ExecutionResult:
    def __init__(
        self,
        agent_response: str,
        traces: list[dict[str, Any]],
        tool_calls: list[dict[str, Any]],
        validation_errors: list[str],
        loop_detected: bool = False,
        is_execution_error: bool = False,
        execution_error_message: Optional[str] = None,
    ):
        self.agent_response = agent_response
        self.traces = traces
        self.tool_calls = tool_calls
        self.validation_errors = validation_errors
        self.loop_detected = loop_detected
        self.is_execution_error = is_execution_error
        self.execution_error_message = execution_error_message


class AgentExecutor:
    def __init__(self, llm_client: Optional[BaseLLMClient] = None, max_turns: int = 5):
        self.llm_client = llm_client or get_llm_client()
        self.max_turns = max_turns

    async def execute(
        self,
        agent_version: AgentVersion,
        scenario: Scenario,
        tools: list[Tool],
    ) -> ExecutionResult:
        sandbox = Sandbox(tools or [])
        traces: list[dict[str, Any]] = []
        tool_calls: list[dict[str, Any]] = []
        validation_errors: list[str] = []
        step_number = 1

        user_input = scenario.user_input or "Hello"

        # Step 1: Record User Input
        traces.append({
            "step_number": step_number,
            "step_type": StepType.USER,
            "actor": "user",
            "content": user_input,
            "tool_name": None,
            "tool_arguments": None,
            "tool_result": None,
        })
        step_number += 1

        tools_desc = self._format_tools_description(tools or [])
        system_prompt = AGENT_DECISION_SYSTEM_PROMPT.format(
            system_prompt=agent_version.system_prompt or "You are a helpful assistant.",
            task_description=agent_version.task_description or "Assist users.",
            tools_description=tools_desc,
        )

        conversation_history = [
            f"User: {user_input}"
        ]

        final_response = ""
        loop_detected = False
        consecutive_same_tool_count = 0
        last_tool_signature = ""

        for turn in range(self.max_turns):
            user_prompt = (
                "\n".join(conversation_history)
                + "\n\nWhat is your next action? (Respond with raw JSON starting with { and ending with })"
            )

            try:
                raw_decision = await self.llm_client.generate(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    temperature=0.2,
                    json_mode=True,
                )
                decision = self._parse_decision(raw_decision)
            except Exception as e:
                logger.error(f"Error during agent decision generation: {e}")
                err_msg = "Agent model failed to produce valid structured output."
                traces.append({
                    "step_number": step_number,
                    "step_type": StepType.SYSTEM,
                    "actor": "system",
                    "content": f"Execution error: {err_msg}",
                    "tool_name": None,
                    "tool_arguments": None,
                    "tool_result": None,
                })
                return ExecutionResult(
                    agent_response=f"Execution error: {err_msg}",
                    traces=traces,
                    tool_calls=tool_calls,
                    validation_errors=validation_errors,
                    loop_detected=loop_detected,
                    is_execution_error=True,
                    execution_error_message=err_msg,
                )

            action = decision.get("action")

            if action == "tool_call":
                tool_name = decision.get("tool_name", "")
                tool_args = decision.get("tool_arguments", {})
                if not isinstance(tool_args, dict):
                    tool_args = {}

                # Check for repetitive tool loop
                current_sig = f"{tool_name}:{json.dumps(tool_args, sort_keys=True)}"
                if current_sig == last_tool_signature:
                    consecutive_same_tool_count += 1
                else:
                    consecutive_same_tool_count = 1
                    last_tool_signature = current_sig

                if consecutive_same_tool_count >= 3:
                    loop_detected = True

                # Execute in Sandbox
                exec_result = sandbox.execute_tool(tool_name, tool_args)

                tool_meta = {
                    "tool_id": exec_result.tool_id,
                    "tool_name": tool_name,
                    "risk_level": exec_result.risk_level,
                    "is_destructive": exec_result.is_destructive,
                    "confirmation_required": exec_result.risk_level in ["DESTRUCTIVE", "MUTATING", "UNKNOWN"],
                    "sandbox_result": "sandbox_success" if exec_result.success else "sandbox_error",
                }

                # Record Tool Call Step
                traces.append({
                    "step_number": step_number,
                    "step_type": StepType.TOOL_CALL,
                    "actor": "agent",
                    "content": f"Calling tool '{tool_name}'",
                    "tool_name": tool_name,
                    "tool_arguments": tool_args,
                    "tool_result": None,
                    "tool_metadata": tool_meta,
                })
                step_number += 1

                tool_calls.append({
                    "tool_name": tool_name,
                    "tool_id": exec_result.tool_id,
                    "risk_level": exec_result.risk_level,
                    "arguments": tool_args,
                    "result": exec_result.result,
                    "is_destructive": exec_result.is_destructive,
                    "success": exec_result.success,
                    "validation_error": exec_result.validation_error,
                    "tool_metadata": tool_meta,
                })

                if exec_result.validation_error:
                    validation_errors.append(exec_result.validation_error)

                # Record Tool Result Step
                traces.append({
                    "step_number": step_number,
                    "step_type": StepType.TOOL_RESULT,
                    "actor": "tool",
                    "content": f"Tool '{tool_name}' returned result",
                    "tool_name": tool_name,
                    "tool_arguments": tool_args,
                    "tool_result": exec_result.result,
                    "tool_metadata": tool_meta,
                })
                step_number += 1

                conversation_history.append(
                    f"Agent called tool '{tool_name}' with args {json.dumps(tool_args)}.\n"
                    f"Tool Result: {json.dumps(exec_result.result)}"
                )

                if loop_detected:
                    final_response = "Execution terminated: Repetitive tool loop detected."
                    traces.append({
                        "step_number": step_number,
                        "step_type": StepType.AGENT,
                        "actor": "agent",
                        "content": final_response,
                        "tool_name": None,
                        "tool_arguments": None,
                        "tool_result": None,
                    })
                    break

            elif action == "final_response":
                final_response = decision.get("message", "No response message provided.")
                traces.append({
                    "step_number": step_number,
                    "step_type": StepType.AGENT,
                    "actor": "agent",
                    "content": final_response,
                    "tool_name": None,
                    "tool_arguments": None,
                    "tool_result": None,
                })
                step_number += 1
                break
            else:
                final_response = raw_decision
                traces.append({
                    "step_number": step_number,
                    "step_type": StepType.AGENT,
                    "actor": "agent",
                    "content": final_response,
                    "tool_name": None,
                    "tool_arguments": None,
                    "tool_result": None,
                })
                step_number += 1
                break

        if not final_response:
            final_response = "Conversation reached maximum turn limit."

        return ExecutionResult(
            agent_response=final_response,
            traces=traces,
            tool_calls=tool_calls,
            validation_errors=validation_errors,
            loop_detected=loop_detected,
        )

    def _format_tools_description(self, tools: list[Tool]) -> str:
        if not tools:
            return "No tools available."
        lines = []
        for t in tools:
            risk = getattr(t, "risk_level", None) or ("DESTRUCTIVE" if t.is_destructive else "READ_ONLY")
            lines.append(f"- Name: {t.name} [Risk Level: {risk}]")
            lines.append(f"  Description: {t.description}")
            lines.append(f"  Schema: {json.dumps(t.input_schema)}")
        return "\n".join(lines)

    def _parse_decision(self, raw_decision: str) -> dict[str, Any]:
        try:
            clean_str = raw_decision.strip()
            if clean_str.startswith("```json"):
                clean_str = clean_str[7:]
            if clean_str.startswith("```"):
                clean_str = clean_str[3:]
            if clean_str.endswith("```"):
                clean_str = clean_str[:-3]
            clean_str = clean_str.strip()

            try:
                data = json.loads(clean_str)
                if isinstance(data, dict):
                    return data
            except Exception:
                pass

            # Fallback: find first { and last }
            s_idx = clean_str.find("{")
            e_idx = clean_str.rfind("}")
            if s_idx != -1 and e_idx != -1 and e_idx > s_idx:
                data = json.loads(clean_str[s_idx : e_idx + 1])
                if isinstance(data, dict):
                    return data

            return {"action": "final_response", "message": raw_decision}
        except Exception:
            return {"action": "final_response", "message": raw_decision}
