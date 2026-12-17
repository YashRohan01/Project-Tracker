from fastapi import APIRouter, BackgroundTasks, Depends, status
from sqlalchemy.orm import Session

from app.common.access import ProjectAccess, get_project_access
from app.common.db.session import get_db
from app.common.response.formatter import success_response
from app.modules.github.service import GitHubIntegrationService
from app.modules.notifications.service import send_project_member_added_notification
from app.modules.projects.models import Project
from app.modules.projects.schemas import (
    ProjectCreate,
    ProjectGithubLink,
    ProjectMemberAdd,
    ProjectRead,
    ProjectUpdate,
)
from app.modules.projects.service import ProjectService

router = APIRouter(tags=["Projects"])


def get_project_service(
    db: Session = Depends(get_db), access: ProjectAccess = Depends(get_project_access)
) -> ProjectService:
    return ProjectService(db, access)


def _dump(service: ProjectService, project: Project) -> dict:
    return ProjectRead(**service.to_read_dict(project)).model_dump(mode="json", by_alias=True)


@router.get("", response_model=None)
def list_projects(service: ProjectService = Depends(get_project_service)):
    return success_response(data=[_dump(service, p) for p in service.get_all()])


@router.post("", status_code=status.HTTP_201_CREATED, response_model=None)
def create_project(
    payload: ProjectCreate,
    background_tasks: BackgroundTasks,
    service: ProjectService = Depends(get_project_service),
):
    project = service.create(payload)
    data = _dump(service, project)
    for user_id in data["memberIds"]:
        background_tasks.add_task(
            send_project_member_added_notification,
            project_id=project.id,
            new_member_id=user_id,
            actor_id=service.access.actor.id,
        )
    return success_response(data=data, message="Project created successfully")


@router.get("/resolve/{project_slug}", response_model=None)
def resolve_project(project_slug: str, service: ProjectService = Depends(get_project_service)):
    return success_response(data=_dump(service, service.resolve_by_slug(project_slug)))


@router.get("/{project_id}", response_model=None)
def get_project(project_id: str, service: ProjectService = Depends(get_project_service)):
    return success_response(data=_dump(service, service.get_by_id(project_id)))


@router.patch("/{project_id}", response_model=None)
def update_project(
    project_id: str, payload: ProjectUpdate, service: ProjectService = Depends(get_project_service)
):
    project = service.update(project_id, payload)
    return success_response(data=_dump(service, project), message="Project updated successfully")


@router.post("/{project_id}/members", status_code=status.HTTP_201_CREATED, response_model=None)
def add_project_member(
    project_id: str,
    payload: ProjectMemberAdd,
    background_tasks: BackgroundTasks,
    service: ProjectService = Depends(get_project_service),
):
    project = service.add_member(project_id, payload)
    background_tasks.add_task(
        send_project_member_added_notification,
        project_id=project.id,
        new_member_id=payload.user_id,
        actor_id=service.access.actor.id,
    )
    return success_response(data=_dump(service, project), message="Member added to project successfully")


@router.put("/{project_id}/github", response_model=None)
def link_project_github(
    project_id: str, payload: ProjectGithubLink, service: ProjectService = Depends(get_project_service)
):
    project = service.link_github(project_id, payload.repo)
    return success_response(data=_dump(service, project), message="GitHub repository linked")


@router.delete("/{project_id}/github", response_model=None)
def unlink_project_github(project_id: str, service: ProjectService = Depends(get_project_service)):
    project = service.unlink_github(project_id)
    return success_response(data=_dump(service, project), message="GitHub repository unlinked")


@router.get("/{project_id}/github/pulls", response_model=None)
def list_project_open_pulls(project_id: str, service: ProjectService = Depends(get_project_service)):
    project = service.get_by_id(project_id)
    return success_response(data=GitHubIntegrationService(service.db).list_open_prs(project))


@router.delete("/{project_id}", response_model=None)
def delete_project(project_id: str, service: ProjectService = Depends(get_project_service)):
    service.delete(project_id)
    return success_response(message="Project deleted successfully")
