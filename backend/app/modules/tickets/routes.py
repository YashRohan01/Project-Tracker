from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.common.access import ProjectAccess, get_project_access
from app.common.db.session import get_db
from app.common.deps.auth import get_current_user
from app.common.errors.exceptions import ValidationError
from app.common.response.formatter import success_response
from app.modules.github.service import GitHubIntegrationService
from app.modules.notifications.service import (
    send_stage_changed_notification,
    send_ticket_assigned_notification,
)
from app.modules.projects.models import Project
from app.modules.stages.models import Stage
from app.modules.tickets.models import Ticket
from app.modules.tickets.schemas import TicketCreate, TicketRead, TicketUpdate
from app.modules.tickets.service import TicketService
from app.modules.users.models import User

router = APIRouter(tags=["Tickets"])


def get_ticket_service(db: Session = Depends(get_db)) -> TicketService:
    return TicketService(db)


def _plural(count: int, word: str) -> str:
    return f"{count} {word}{'' if count == 1 else 's'}"


def _assert_type_change_allowed(db: Session, ticket: Ticket, new_type: str) -> None:
    """A ticket keeps its id (so its comments, attachments and history) when
    its type changes; only a change that would strand tickets under it is refused."""
    if ticket.type == "release" or new_type == "release":
        raise ValidationError("Releases can't be converted to or from other ticket types.")
    if ticket.type == "story":
        children = db.scalar(
            select(func.count()).select_from(Ticket).where(Ticket.story_id == ticket.id, Ticket.type.in_(("task", "bug")))
        )
        if children:
            raise ValidationError(
                f"This story still has {_plural(children, 'task/bug')} under it. Move them to another story first."
            )
    if ticket.type == "epic":
        children = db.scalar(select(func.count()).select_from(Ticket).where(Ticket.epic_id == ticket.id))
        if children:
            raise ValidationError(
                f"This epic still has {_plural(children, 'ticket')} under it. Move them to another epic first."
            )


# Columns that can't be empty: an explicit null means "leave as is".
_REQUIRED_FIELDS = {"stage_id", "type", "title", "description", "priority", "labels"}


@router.get("", response_model=None)
def list_tickets(
    project_id: Optional[str] = None,
    access: ProjectAccess = Depends(get_project_access),
    service: TicketService = Depends(get_ticket_service),
):
    if project_id:
        access.assert_member(project_id)
    dicts = service.list_read_dicts(project_id, visible_project_ids=access.visible_project_ids())
    data = [TicketRead(**d).model_dump(mode="json", by_alias=True) for d in dicts]
    return success_response(data=data, message="Tickets retrieved successfully")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=None)
def create_ticket(
    payload: TicketCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
    access: ProjectAccess = Depends(get_project_access),
    service: TicketService = Depends(get_ticket_service),
):
    access.assert_member(payload.project_id)
    project = db.get(Project, payload.project_id)
    service.assert_references_allowed(project.id, payload.model_dump(), access)

    ticket = service.create(payload, project_key=project.key, actor_id=actor.id)

    if payload.assigned_to_ids:
        background_tasks.add_task(
            send_ticket_assigned_notification,
            ticket_id=ticket.id,
            new_assignee_ids=payload.assigned_to_ids,
            actor_id=actor.id,
        )

    data = TicketRead(**service.to_read_dict(ticket)).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Ticket created successfully")


@router.get("/{ticket_id}", response_model=None)
def get_ticket(
    ticket_id: str,
    access: ProjectAccess = Depends(get_project_access),
    service: TicketService = Depends(get_ticket_service),
):
    ticket = service.get_by_id(ticket_id)
    access.assert_member(ticket.project_id, missing="Ticket not found.")
    data = TicketRead(**service.to_read_dict(ticket)).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Ticket retrieved successfully")


@router.get("/{ticket_id}/github/commits", response_model=None)
def list_ticket_github_commits(
    ticket_id: str,
    db: Session = Depends(get_db),
    access: ProjectAccess = Depends(get_project_access),
    service: TicketService = Depends(get_ticket_service),
):
    ticket = service.get_by_id(ticket_id)
    access.assert_member(ticket.project_id, missing="Ticket not found.")
    project = db.get(Project, ticket.project_id)
    commits = GitHubIntegrationService(db).list_ticket_commits(project, ticket)
    return success_response(data=commits, message="Tagged commits retrieved")


@router.patch("/{ticket_id}", response_model=None)
def update_ticket(
    ticket_id: str,
    payload: TicketUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
    access: ProjectAccess = Depends(get_project_access),
    service: TicketService = Depends(get_ticket_service),
):
    old_ticket = service.get_by_id(ticket_id)
    access.assert_member(old_ticket.project_id, missing="Ticket not found.")
    old_stage_id = old_ticket.stage_id
    old_assignee_ids = set(service.get_assignee_ids(ticket_id))

    payload = TicketUpdate(
        **{
            k: v
            for k, v in payload.model_dump(exclude_unset=True).items()
            if v is not None or k not in _REQUIRED_FIELDS
        }
    )
    changes = payload.model_dump(exclude_unset=True, exclude={"note"})
    # Only what's new is checked, so a ticket still saves when, say, an epic it
    # already had has since changed type.
    new_values = {k: v for k, v in changes.items() if v != getattr(old_ticket, k, None)}
    if "assigned_to_ids" in changes:
        new_values["assigned_to_ids"] = set(changes["assigned_to_ids"] or []) - old_assignee_ids
    if "linked_ticket_ids" in changes:
        new_values["linked_ticket_ids"] = set(changes["linked_ticket_ids"] or []) - set(
            service.get_linked_ids(ticket_id)
        )
    service.assert_references_allowed(old_ticket.project_id, new_values, access, ticket_id=ticket_id)
    if "type" in new_values:
        _assert_type_change_allowed(db, old_ticket, changes["type"])

    ticket = service.update(ticket_id, payload, actor_id=actor.id)

    # 1. Trigger notification if new assignees were added
    if payload.assigned_to_ids is not None:
        new_assignees = [uid for uid in payload.assigned_to_ids if uid not in old_assignee_ids]
        if new_assignees:
            background_tasks.add_task(
                send_ticket_assigned_notification,
                ticket_id=ticket.id,
                new_assignee_ids=new_assignees,
                actor_id=actor.id,
            )

    # 2. Trigger notification if stage progressed
    if payload.stage_id and payload.stage_id != old_stage_id:
        old_stage = db.get(Stage, old_stage_id)
        new_stage = db.get(Stage, payload.stage_id)
        old_name = old_stage.name if old_stage else "Previous Stage"
        new_name = new_stage.name if new_stage else "New Stage"
        background_tasks.add_task(
            send_stage_changed_notification,
            ticket_id=ticket.id,
            old_stage_name=old_name,
            new_stage_name=new_name,
            actor_id=actor.id,
        )

    data = TicketRead(**service.to_read_dict(ticket)).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Ticket updated successfully")


@router.delete("/{ticket_id}", response_model=None)
def delete_ticket(
    ticket_id: str,
    access: ProjectAccess = Depends(get_project_access),
    service: TicketService = Depends(get_ticket_service),
):
    ticket = service.get_by_id(ticket_id)
    access.assert_member(ticket.project_id, missing="Ticket not found.")
    service.delete(ticket_id)
    return success_response(data=None, message="Ticket deleted successfully")
