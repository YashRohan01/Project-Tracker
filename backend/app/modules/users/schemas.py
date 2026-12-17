from datetime import datetime

from pydantic import Field

from app.common.schemas.camel import CamelModel


class UserRead(CamelModel):
    """What signed-in people see about each other. Never add credentials here."""

    id: str
    name: str
    email: str
    public_url: str
    avatar_color: str
    created_at: datetime
    updated_at: datetime


class UserPublicUrlUpdate(CamelModel):
    public_url: str = Field(..., min_length=2, max_length=120, description="New vanity URL slug")
