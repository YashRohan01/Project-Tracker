"""Protections applied to every request and response (plain ASGI middleware)."""

from starlette.datastructures import MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.common.response.formatter import error_response

# The largest legitimate request is a 5 MB attachment, ~6.7 MB once base64-encoded.
MAX_REQUEST_BYTES = 8 * 1024 * 1024

CONTENT_SECURITY_POLICY = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        # Attachment previews are data:/blob: URLs; avatars are pull request authors'.
        "img-src 'self' data: blob: https://avatars.githubusercontent.com",
        "media-src 'self' blob:",
        "frame-src blob:",
        "connect-src 'self' data: blob:",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)


class _BodyTooLarge(Exception):
    pass


class BodySizeLimitMiddleware:
    """Counts the bytes that actually arrive, so leaving out or lying about
    Content-Length doesn't get around the limit."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        received = 0
        started = False

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > MAX_REQUEST_BYTES:
                raise _BodyTooLarge
            return message

        async def tracked_send(message: Message) -> None:
            nonlocal started
            started = True
            await send(message)

        declared = dict(scope["headers"]).get(b"content-length", b"")
        try:
            if declared.isdigit() and int(declared) > MAX_REQUEST_BYTES:
                raise _BodyTooLarge
            await self.app(scope, limited_receive, tracked_send)
        except _BodyTooLarge:
            if not started:
                message = f"Request is too large (max {MAX_REQUEST_BYTES // (1024 * 1024)}MB)."
                await JSONResponse(error_response(message), status_code=413)(scope, receive, send)


class SecurityHeadersMiddleware:
    def __init__(self, app: ASGIApp, https: bool):
        self.app = app
        self.headers = {
            "Content-Security-Policy": CONTENT_SECURITY_POLICY,
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "strict-origin-when-cross-origin",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        }
        if https:
            self.headers["Strict-Transport-Security"] = "max-age=31536000"

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        is_api = scope["path"].startswith("/api/")
        # FastAPI's API reference (development only) loads its UI from a CDN.
        is_docs = scope["path"] == "/docs"

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in self.headers.items():
                    if not (is_docs and name == "Content-Security-Policy"):
                        headers[name] = value
                if is_api:
                    headers["Cache-Control"] = "no-store"
            await send(message)

        await self.app(scope, receive, send_with_headers)
