from typing import Any, Optional


class AppError(Exception):
    """Base application exception."""

    def __init__(
        self,
        message: str = "An unexpected error occurred.",
        status_code: int = 500,
        errors: Optional[Any] = None,
    ):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.errors = errors


class NotFoundError(AppError):
    def __init__(self, message: str = "Resource not found.", errors: Optional[Any] = None):
        super().__init__(message=message, status_code=404, errors=errors)


class ValidationError(AppError):
    def __init__(self, message: str = "Validation failed.", errors: Optional[Any] = None):
        super().__init__(message=message, status_code=422, errors=errors)


class ConflictError(AppError):
    def __init__(self, message: str = "Resource conflict occurred.", errors: Optional[Any] = None):
        super().__init__(message=message, status_code=409, errors=errors)


class UnauthorizedError(AppError):
    def __init__(self, message: str = "Authentication required.", errors: Optional[Any] = None):
        super().__init__(message=message, status_code=401, errors=errors)


class ForbiddenError(AppError):
    def __init__(self, message: str = "Access denied.", errors: Optional[Any] = None):
        super().__init__(message=message, status_code=403, errors=errors)


class TooManyRequestsError(AppError):
    def __init__(self, message: str = "Too many attempts. Try again later.", errors: Optional[Any] = None):
        super().__init__(message=message, status_code=429, errors=errors)
