from datetime import datetime
from typing import List, Literal, Optional

from pydantic import Field

from app.common.schemas.camel import CamelModel

CommentFormat = Literal["text", "markdown"]

# The quick-reaction palette offered on every comment; anything else is refused.
REACTION_EMOJIS = ("👍", "❤️", "😆", "😮")


class CommentReactionRead(CamelModel):
    emoji: str
    user_ids: List[str]


class CommentRead(CamelModel):
    id: str
    ticket_id: str
    author_id: str
    parent_id: Optional[str] = None
    text: str
    format: CommentFormat
    created_at: datetime
    edited_at: Optional[datetime] = None
    reactions: List[CommentReactionRead] = Field(default_factory=list)


class CommentCreate(CamelModel):
    ticket_id: str
    text: str = Field(..., min_length=1, max_length=20_000)
    format: CommentFormat = "text"
    # Reply to this comment (which can itself be a reply).
    parent_id: Optional[str] = None


class CommentUpdate(CamelModel):
    text: str = Field(..., min_length=1, max_length=20_000)


class CommentReactionCreate(CamelModel):
    emoji: str = Field(..., min_length=1, max_length=16)
