from datetime import datetime
from typing import Dict, List, Literal, Optional

from pydantic import Field, field_validator

from app.common.schemas.camel import CamelModel

ProjectStatus = Literal["active", "archived"]


class ProjectCreate(CamelModel):
    name: str = Field(..., min_length=2, max_length=100, description="Project Name")
    key: str = Field(..., description="Project Key, e.g. WEB")
    purpose: Optional[str] = Field(None, max_length=300, description="Short one-line purpose statement")
    description: Optional[str] = Field(None, max_length=100_000, description="Detailed description")
    member_ids: List[str] = Field(default_factory=list, max_length=200)

    @field_validator("key", mode="before")
    @classmethod
    def normalize_key(cls, v: str) -> str:
        v = str(v).strip().upper()
        # Letters and digits only: ticket keys (WEB-12) go into URLs and are
        # searched for in commit messages.
        if not (2 <= len(v) <= 10 and v.isascii() and v.isalnum() and v[0].isalpha()):
            raise ValueError("Use 2 to 10 letters or digits, starting with a letter.")
        return v


class ProjectGithubLink(CamelModel):
    repo: str = Field(..., max_length=200, pattern=r"^[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9._-]+$")

    @field_validator("repo")
    @classmethod
    def reject_dot_names(cls, v: str) -> str:
        # It goes into a GitHub API path, where ".." would point somewhere else.
        if v.split("/")[1] in {".", ".."}:
            raise ValueError("Enter a repository as owner/name.")
        return v


class ProjectMemberAdd(CamelModel):
    user_id: str = Field(..., description="ID of the user to add to the project")


class ProjectUpdate(CamelModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    purpose: Optional[str] = Field(None, max_length=300)
    description: Optional[str] = Field(None, max_length=100_000)
    status: Optional[ProjectStatus] = None


class ProjectRead(CamelModel):
    id: str
    name: str
    key: str
    public_url: str
    purpose: Optional[str] = None
    description: Optional[str] = None
    creator_id: Optional[str] = None
    status: ProjectStatus = "active"
    member_ids: List[str] = Field(default_factory=list)
    member_joined_at: Dict[str, datetime] = Field(default_factory=dict)
    stage_ids: List[str] = Field(default_factory=list)
    github_repo: Optional[str] = None
    created_at: datetime
    updated_at: datetime
