from pydantic import Field, field_validator

from app.common.schemas.camel import CamelModel
from app.common.security.passwords import MAX_PASSWORD_LENGTH


def _clean_email(value: str) -> str:
    value = value.strip().lower()
    local, _, domain = value.partition("@")
    if not local or "." not in domain or "@" in domain or any(c.isspace() for c in value):
        raise ValueError("Enter a valid email address.")
    return value


class LoginRequest(CamelModel):
    email: str = Field(..., max_length=255)
    password: str = Field(..., min_length=1, max_length=MAX_PASSWORD_LENGTH)


class RegisterRequest(LoginRequest):
    name: str = Field(..., min_length=1, max_length=100)
    signup_code: str = Field("", max_length=200)

    _email = field_validator("email")(_clean_email)


class PasswordChange(CamelModel):
    current_password: str = Field("", max_length=MAX_PASSWORD_LENGTH)
    new_password: str = Field(..., max_length=MAX_PASSWORD_LENGTH)


class GithubTokenUpdate(CamelModel):
    token: str = Field(..., min_length=20, max_length=300)
