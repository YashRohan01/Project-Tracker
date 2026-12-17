from typing import Any, Optional
from pydantic import BaseModel


class ApiResponse(BaseModel):
    success: bool = True
    message: str = "Operation completed successfully."
    data: Optional[Any] = None
    errors: Optional[Any] = None


def success_response(
    data: Any = None, message: str = "Operation completed successfully."
) -> dict[str, Any]:
    return ApiResponse(
        success=True, message=message, data=data, errors=None
    ).model_dump()


def error_response(
    message: str = "An error occurred.", errors: Any = None
) -> dict[str, Any]:
    return ApiResponse(
        success=False, message=message, data=None, errors=errors
    ).model_dump()
