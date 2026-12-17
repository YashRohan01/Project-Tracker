import logging
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import JSONResponse

from app.common.errors.exceptions import AppError
from app.common.response.formatter import error_response

logger = logging.getLogger("lanework.errors")


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
        logger.warning(
            "AppError: %s (status=%d, url=%s)",
            exc.message,
            exc.status_code,
            request.url.path,
        )
        return JSONResponse(
            status_code=exc.status_code,
            content=error_response(message=exc.message, errors=exc.errors),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        # Pydantic's details echo what was sent, which can be a password, so
        # only the field and reason are kept.
        errors = [{"loc": list(e["loc"]), "msg": e["msg"]} for e in exc.errors()]
        logger.info("Validation error at %s: %s", request.url.path, errors)
        first = errors[0] if errors else {"loc": [], "msg": "Request validation failed."}
        field = next((str(part) for part in reversed(first["loc"]) if isinstance(part, str) and part != "body"), "")
        reason = first["msg"].removeprefix("Value error, ")
        return JSONResponse(
            status_code=422,
            content=error_response(
                message=f"{field}: {reason}" if field else reason,
                errors=errors,
            ),
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=error_response(
                message=str(exc.detail) if exc.detail else "HTTP error occurred."
            ),
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        logger.exception("Unhandled server exception at %s: %s", request.url.path, exc)
        return JSONResponse(
            status_code=500,
            content=error_response(
                message="An internal server error occurred."
            ),
        )
