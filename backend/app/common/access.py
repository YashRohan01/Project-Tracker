"""Who can reach which project's data. There are no roles: a project belongs to
its members, every member can do everything in it, and to everyone else it
doesn't exist (404, so ids can't be probed)."""

from typing import Optional, Set

from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.common.db.session import get_db
from app.common.deps.auth import get_current_user
from app.common.errors.exceptions import NotFoundError
from app.modules.projects.models import ProjectMember
from app.modules.users.models import User


class ProjectAccess:
    def __init__(self, db: Session, actor: User):
        self.db = db
        self.actor = actor
        self._project_ids: Optional[Set[str]] = None

    def visible_project_ids(self) -> Set[str]:
        """The actor's own projects, for filtering list endpoints."""
        if self._project_ids is None:
            stmt = select(ProjectMember.project_id).where(ProjectMember.user_id == self.actor.id)
            self._project_ids = set(self.db.scalars(stmt).all())
        return self._project_ids

    def assert_member(self, project_id: str, missing: str = "Project not found.") -> None:
        if project_id not in self.visible_project_ids():
            raise NotFoundError(missing)


def get_project_access(
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> ProjectAccess:
    return ProjectAccess(db, actor)
