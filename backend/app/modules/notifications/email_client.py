"""Sends email through Brevo's HTTP API.

HTTP rather than SMTP because free hosts commonly block outgoing mail ports.
Does nothing until BREVO_API_KEY and EMAIL_SENDER are set."""

import logging

import httpx

from app.common.config.settings import get_settings

logger = logging.getLogger("lanework.notifications.email")


def is_email_enabled() -> bool:
    settings = get_settings()
    return bool(settings.brevo_api_key and settings.email_sender)


def send_email(*, to_email: str, subject: str, html_body: str, text_body: str) -> None:
    """Never raises: a failed notification must not affect what triggered it."""
    settings = get_settings()
    try:
        httpx.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={"api-key": settings.brevo_api_key},
            json={
                "sender": {"email": settings.email_sender, "name": settings.app_name},
                "to": [{"email": to_email}],
                "subject": subject,
                "htmlContent": html_body,
                "textContent": text_body,
            },
            timeout=15.0,
        ).raise_for_status()
    except httpx.HTTPStatusError as exc:
        logger.error("Email '%s' was refused: %s %s", subject, exc.response.status_code, exc.response.text[:300])
    except httpx.HTTPError as exc:
        logger.error("Email '%s' could not be sent: %s", subject, exc)
