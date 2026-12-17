from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy.orm import Session

from app.common.access import ProjectAccess, get_project_access
from app.common.db.session import get_db
from app.common.deps.auth import get_current_user
from app.common.errors.exceptions import ForbiddenError, NotFoundError
from app.common.response.formatter import success_response
from app.modules.comments.models import Comment
from app.modules.comments.schemas import CommentCreate, CommentReactionCreate, CommentRead, CommentUpdate
from app.modules.comments.service import CommentService
from app.modules.notifications.service import (
    extract_mentioned_user_ids,
    send_comment_mention_notification,
)
from app.modules.tickets.models import Ticket
from app.modules.users.models import User

router = APIRouter(tags=["Comments"])


def get_comment_service(db: Session = Depends(get_db)) -> CommentService:
    return CommentService(db)


def _visible_comment(db: Session, access: ProjectAccess, service: CommentService, comment_id: str) -> Comment:
    comment = service.get_by_id(comment_id)
    ticket = db.get(Ticket, comment.ticket_id)
    if not ticket:
        raise NotFoundError(f"Ticket with ID '{comment.ticket_id}' not found.")
    access.assert_member(ticket.project_id, missing="Comment not found.")
    return comment


@router.get("", response_model=None)
def list_comments(
    ticket_id: Optional[str] = None,
    access: ProjectAccess = Depends(get_project_access),
    service: CommentService = Depends(get_comment_service),
):
    dicts = service.list_read_dicts(ticket_id, visible_project_ids=access.visible_project_ids())
    data = [CommentRead(**d).model_dump(mode="json", by_alias=True) for d in dicts]
    return success_response(data=data, message="Comments retrieved successfully")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=None)
def create_comment(
    payload: CommentCreate,
    background_tasks: BackgroundTasks,
    actor: User = Depends(get_current_user),
    access: ProjectAccess = Depends(get_project_access),
    db: Session = Depends(get_db),
    service: CommentService = Depends(get_comment_service),
):
    ticket = db.get(Ticket, payload.ticket_id)
    if not ticket:
        raise NotFoundError(f"Ticket with ID '{payload.ticket_id}' not found.")
    access.assert_member(ticket.project_id, missing="Ticket not found.")
    comment = service.create(payload, actor_id=actor.id)

    mentioned_ids = extract_mentioned_user_ids(comment.text)
    if mentioned_ids:
        background_tasks.add_task(
            send_comment_mention_notification,
            ticket_id=comment.ticket_id,
            comment_text=comment.text,
            mentioned_user_ids=mentioned_ids,
            actor_id=actor.id,
        )

    data = CommentRead(**service.to_read_dict(comment)).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Comment created successfully")


@router.patch("/{comment_id}", response_model=None)
def update_comment(
    comment_id: str,
    payload: CommentUpdate,
    background_tasks: BackgroundTasks,
    actor: User = Depends(get_current_user),
    access: ProjectAccess = Depends(get_project_access),
    db: Session = Depends(get_db),
    service: CommentService = Depends(get_comment_service),
):
    comment = _visible_comment(db, access, service, comment_id)
    if comment.author_id != actor.id:
        raise ForbiddenError("Only the person who wrote a comment can edit it.")
    already_mentioned = set(extract_mentioned_user_ids(comment.text))
    comment = service.update_text(comment, payload.text)

    # Only people the edit newly mentions hear about it.
    newly_mentioned = [uid for uid in extract_mentioned_user_ids(comment.text) if uid not in already_mentioned]
    if newly_mentioned:
        background_tasks.add_task(
            send_comment_mention_notification,
            ticket_id=comment.ticket_id,
            comment_text=comment.text,
            mentioned_user_ids=newly_mentioned,
            actor_id=actor.id,
        )

    data = CommentRead(**service.to_read_dict(comment)).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Comment updated successfully")


@router.post("/{comment_id}/reactions", response_model=None)
def add_reaction(
    comment_id: str,
    payload: CommentReactionCreate,
    actor: User = Depends(get_current_user),
    access: ProjectAccess = Depends(get_project_access),
    db: Session = Depends(get_db),
    service: CommentService = Depends(get_comment_service),
):
    comment = _visible_comment(db, access, service, comment_id)
    service.add_reaction(comment, actor.id, payload.emoji)
    data = CommentRead(**service.to_read_dict(comment)).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Reaction added")


@router.delete("/{comment_id}/reactions", response_model=None)
def remove_reaction(
    comment_id: str,
    emoji: str = Query(..., min_length=1, max_length=16),
    actor: User = Depends(get_current_user),
    access: ProjectAccess = Depends(get_project_access),
    db: Session = Depends(get_db),
    service: CommentService = Depends(get_comment_service),
):
    comment = _visible_comment(db, access, service, comment_id)
    service.remove_reaction(comment, actor.id, emoji)
    data = CommentRead(**service.to_read_dict(comment)).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Reaction removed")
