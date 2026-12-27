import logging
from collections.abc import Awaitable, Callable
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.models.user import UserPublic, UserRole
from app.services.ai.exceptions import SarvamBadRequestError
from app.services.ai.schemas import ToolExecutionResult

logger = logging.getLogger(__name__)


class CustomerOrdersInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str = Field(..., min_length=1, max_length=64)
    limit: int = Field(default=5, ge=1, le=20)


class OrderLookupInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str = Field(..., min_length=1, max_length=64)
    order_ref: str = Field(..., min_length=3, max_length=64)


ToolHandler = Callable[[BaseModel, UserPublic], Awaitable[ToolExecutionResult]]


class AIToolRegistry:
    """Controlled registry of read-only backend tools for AI workflows."""

    def __init__(self) -> None:
        self._schemas: dict[str, type[BaseModel]] = {
            "get_customer_orders": CustomerOrdersInput,
            "get_order_tracking": OrderLookupInput,
            "verify_payment_status": OrderLookupInput,
            "check_refund_status": OrderLookupInput,
        }
        self._handlers: dict[str, ToolHandler] = {
            "get_customer_orders": self._handle_unverified_readonly,
            "get_order_tracking": self._handle_unverified_readonly,
            "verify_payment_status": self._handle_unverified_readonly,
            "check_refund_status": self._handle_unverified_readonly,
        }

    def list_allowed_tools(self) -> list[str]:
        return sorted(self._schemas.keys())

    async def execute(
        self,
        tool_name: str,
        raw_arguments: dict[str, Any],
        current_user: UserPublic,
    ) -> ToolExecutionResult:
        """Validate schema, user role, and ownership before executing any tool."""
        schema = self._schemas.get(tool_name)
        handler = self._handlers.get(tool_name)
        if schema is None or handler is None:
            raise SarvamBadRequestError(
                f"Tool '{tool_name}' is not in the allowed read-only registry."
            )

        try:
            validated = schema.model_validate(raw_arguments)
        except ValidationError as exc:
            raise SarvamBadRequestError(
                f"Invalid arguments for tool '{tool_name}'."
            ) from exc

        target_customer_id = getattr(validated, "customer_id", None)
        if (
            current_user.role == UserRole.CUSTOMER
            and target_customer_id != current_user.id
        ):
            raise PermissionError(
                "Customers may only invoke read-only tools for their own account."
            )

        logger.info(
            "Executing read-only AI tool '%s' for actor_role='%s'",
            tool_name,
            current_user.role.value,
        )
        return await handler(validated, current_user)

    async def _handle_unverified_readonly(
        self, validated: BaseModel, current_user: UserPublic
    ) -> ToolExecutionResult:
        # Order/payment backend service is not connected yet; never fabricate data.
        return ToolExecutionResult(
            tool_name="readonly_lookup",
            verified=False,
            data={"requested": validated.model_dump()},
            note=(
                "Live order and payment verification is not connected yet. "
                "No order or refund data was fabricated."
            ),
        )
