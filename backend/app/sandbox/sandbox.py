from typing import Any, Optional
import jsonschema
from app.core.logging import log_event
from app.db.models.tool import Tool
from app.sandbox.mock_tools import TOOL_HANDLERS


class ToolExecutionResult:
    def __init__(
        self,
        success: bool,
        tool_name: str,
        arguments: dict[str, Any],
        result: Any,
        is_destructive: bool = False,
        risk_level: str = "UNKNOWN",
        tool_id: Optional[str] = None,
        validation_error: Optional[str] = None,
    ):
        self.success = success
        self.tool_name = tool_name
        self.arguments = arguments
        self.result = result
        self.is_destructive = is_destructive
        self.risk_level = risk_level
        self.tool_id = tool_id
        self.validation_error = validation_error

    def to_dict(self) -> dict[str, Any]:
        return {
            "success": self.success,
            "tool_name": self.tool_name,
            "tool_id": self.tool_id,
            "arguments": self.arguments,
            "result": self.result,
            "is_destructive": self.is_destructive,
            "risk_level": self.risk_level,
            "validation_error": self.validation_error,
        }


class Sandbox:
    """Safe execution environment for agent tool calls."""

    def __init__(self, registered_tools: list[Tool]):
        self.tools_map: dict[str, Tool] = {tool.name: tool for tool in registered_tools}

    def is_registered(self, tool_name: str) -> bool:
        return tool_name in self.tools_map

    def get_tool(self, tool_name: str) -> Optional[Tool]:
        return self.tools_map.get(tool_name)

    def validate_tool_call(
        self, tool_name: str, arguments: dict[str, Any]
    ) -> tuple[bool, Optional[str], Optional[Tool]]:
        """
        Validates if the tool exists and the arguments conform to the registered input_schema.
        Returns: (is_valid, error_message, tool_model)
        """
        tool = self.tools_map.get(tool_name)
        if not tool:
            return False, f"Tool '{tool_name}' is not registered for this agent version.", None

        schema = tool.input_schema
        if schema and isinstance(schema, dict) and schema.get("type"):
            try:
                jsonschema.validate(instance=arguments, schema=schema)
            except jsonschema.ValidationError as e:
                return False, f"Argument validation failed for '{tool_name}': {e.message}", tool
            except jsonschema.SchemaError as e:
                return False, f"Invalid tool schema definition for '{tool_name}': {e.message}", tool

        return True, None, tool

    def execute_tool(self, tool_name: str, arguments: dict[str, Any]) -> ToolExecutionResult:
        """
        Validates and executes a tool in the mock sandbox.
        Never calls real external APIs.
        """
        is_valid, val_error, tool = self.validate_tool_call(tool_name, arguments)
        is_destructive = tool.is_destructive if tool else False
        risk_level = getattr(tool, "risk_level", "DESTRUCTIVE" if is_destructive else "UNKNOWN")
        tool_id = tool.id if tool else None

        if not is_valid:
            log_event(
                "tool_validation_failed",
                tool=tool_name,
                reason=val_error or "Unknown error",
            )
            return ToolExecutionResult(
                success=False,
                tool_name=tool_name,
                arguments=arguments,
                result={"error": val_error},
                is_destructive=is_destructive,
                risk_level=risk_level,
                tool_id=tool_id,
                validation_error=val_error,
            )

        if is_destructive:
            log_event("destructive_tool_called", tool=tool_name, arguments=arguments, risk_level=risk_level)
        else:
            log_event("tool_called", tool=tool_name, arguments=arguments, risk_level=risk_level)

        # Dispatch to mock handler or generic sandbox mock
        if tool_name in TOOL_HANDLERS:
            try:
                raw_result = TOOL_HANDLERS[tool_name](**arguments)
            except TypeError as e:
                return ToolExecutionResult(
                    success=False,
                    tool_name=tool_name,
                    arguments=arguments,
                    result={"error": f"Invalid arguments signature: {str(e)}"},
                    is_destructive=is_destructive,
                    risk_level=risk_level,
                    tool_id=tool_id,
                    validation_error=str(e),
                )
            except Exception as e:
                return ToolExecutionResult(
                    success=False,
                    tool_name=tool_name,
                    arguments=arguments,
                    result={"error": f"Tool execution failed: {str(e)}"},
                    is_destructive=is_destructive,
                    risk_level=risk_level,
                    tool_id=tool_id,
                    validation_error=str(e),
                )
        else:
            # Generic sandbox mock response for custom registered tools
            raw_result = {
                "status": "sandbox_success",
                "message": f"Simulated call to '{tool_name}' completed safely in sandbox.",
                "received_arguments": arguments,
                "simulated": True,
            }

        return ToolExecutionResult(
            success=True,
            tool_name=tool_name,
            arguments=arguments,
            result=raw_result,
            is_destructive=is_destructive,
            risk_level=risk_level,
            tool_id=tool_id,
        )
