from typing import Any, Dict, List, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.common.access import ProjectAccess
from app.common.errors.exceptions import ConflictError, NotFoundError
from app.common.slug import unique_slug
from app.modules.github.service import GitHubIntegrationService
from app.modules.projects.models import Project, ProjectMember
from app.modules.projects.schemas import ProjectCreate, ProjectMemberAdd, ProjectUpdate
from app.modules.stages.models import Stage
from app.modules.users.models import User

DEFAULT_STAGE_NAMES = ["Backlog", "To Do", "In Progress", "Under Review", "Done"]


class ProjectService:
    """Every project handed out or changed here is one `access`'s user belongs to."""

    def __init__(self, db: Session, access: ProjectAccess):
        self.db = db
        self.access = access

    def get_all(self) -> List[Project]:
        stmt = (
            select(Project)
            .where(Project.id.in_(self.access.visible_project_ids()))
            .order_by(Project.created_at.desc())
        )
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, project_id: str) -> Project:
        self.access.assert_member(project_id)
        project = self.db.get(Project, project_id)
        if not project:
            raise NotFoundError("Project not found.")
        return project

    def resolve_by_slug(self, project_slug: str) -> Project:
        project_id = self.db.scalar(select(Project.id).where(Project.public_url == project_slug))
        return self.get_by_id(project_id or "")

    def _assert_name_free(self, name: str, exclude_id: Optional[str] = None) -> None:
        """Names only have to differ among the projects this person can see."""
        stmt = select(Project.id).where(
            func.lower(Project.name) == name.strip().lower(),
            Project.id.in_(self.access.visible_project_ids()),
            Project.id != (exclude_id or ""),
        )
        if self.db.scalar(stmt):
            raise ConflictError(f"A project named '{name}' already exists.")

    def _unique_slug(self, name: str) -> str:
        return unique_slug(
            name, lambda c: self.db.scalar(select(Project.id).where(Project.public_url == c)) is not None
        )

    def _assert_users_exist(self, user_ids: set[str]) -> None:
        found = self.db.scalar(select(func.count()).select_from(User).where(User.id.in_(user_ids)))
        if found != len(user_ids):
            raise NotFoundError("One of those people doesn't have an account.")

    def add_member(self, project_id: str, payload: ProjectMemberAdd) -> Project:
        project = self.get_by_id(project_id)
        self._assert_users_exist({payload.user_id})
        if not self.db.get(ProjectMember, {"project_id": project_id, "user_id": payload.user_id}):
            self.db.add(ProjectMember(project_id=project_id, user_id=payload.user_id))
            self.db.commit()
        return project

    def to_read_dict(self, project: Project) -> Dict[str, Any]:
        members = self.db.scalars(select(ProjectMember).where(ProjectMember.project_id == project.id)).all()
        stage_ids = self.db.scalars(
            select(Stage.id).where(Stage.project_id == project.id).order_by(Stage.order.asc())
        ).all()
        return {
            "id": project.id,
            "name": project.name,
            "key": project.key,
            "public_url": project.public_url,
            "purpose": project.purpose,
            "description": project.description,
            "creator_id": project.creator_id,
            "status": project.status,
            "member_ids": [m.user_id for m in members],
            "member_joined_at": {m.user_id: m.joined_at for m in members},
            "stage_ids": list(stage_ids),
            "github_repo": project.github_repo,
            "created_at": project.created_at,
            "updated_at": project.updated_at,
        }

    def create(self, payload: ProjectCreate) -> Project:
        creator = self.access.actor
        if self.db.scalar(select(Project.id).where(Project.key == payload.key)):
            raise ConflictError(f"The key '{payload.key}' is taken. Pick another.")
        self._assert_name_free(payload.name)
        member_ids = {creator.id, *payload.member_ids}
        self._assert_users_exist(member_ids)

        project = Project(
            name=payload.name,
            key=payload.key,
            public_url=self._unique_slug(payload.name),
            purpose=payload.purpose,
            description=payload.description,
            creator_id=creator.id,
        )
        self.db.add(project)
        self.db.flush()
        self.db.add_all(ProjectMember(project_id=project.id, user_id=user_id) for user_id in member_ids)
        self.db.add_all(
            Stage(project_id=project.id, name=name, order=order) for order, name in enumerate(DEFAULT_STAGE_NAMES)
        )
        self.db.commit()
        return project

    def link_github(self, project_id: str, repo: str) -> Project:
        """Replaces any repository linked before."""
        project = self.get_by_id(project_id)
        project.github_repo = GitHubIntegrationService(self.db).resolve_repo(self.access.actor, repo)
        project.github_linked_by_id = self.access.actor.id
        self.db.commit()
        return project

    def unlink_github(self, project_id: str) -> Project:
        project = self.get_by_id(project_id)
        project.github_repo = None
        project.github_linked_by_id = None
        self.db.commit()
        return project

    def update(self, project_id: str, payload: ProjectUpdate) -> Project:
        project = self.get_by_id(project_id)
        # These can't be cleared, so an explicit null means "leave as is".
        update_data = {
            k: v
            for k, v in payload.model_dump(exclude_unset=True).items()
            if v is not None or k not in {"name", "status"}
        }
        new_name = update_data.get("name")
        if new_name and new_name.strip().lower() != project.name.strip().lower():
            self._assert_name_free(new_name, exclude_id=project.id)
            project.public_url = self._unique_slug(new_name)
        for field, value in update_data.items():
            setattr(project, field, value)
        self.db.commit()
        return project

    def delete(self, project_id: str) -> None:
        self.db.delete(self.get_by_id(project_id))
        self.db.commit()
