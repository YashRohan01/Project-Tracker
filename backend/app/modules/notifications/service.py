"""Decides who hears about what. Runs in the background after the response is
sent, and only when email is set up. Nobody is told about their own actions."""

import logging
import re
from contextlib import contextmanager
from typing import Iterable, Iterator, List, Optional, Set
from urllib.parse import quote

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.common.config.settings import get_settings
from app.common.db.session import get_session_factory
from app.modules.notifications.email_client import is_email_enabled, send_email
from app.modules.notifications.templates import render_email
from app.modules.projects.models import Project, ProjectMember
from app.modules.tickets.models import Ticket, TicketAssignee
from app.modules.users.models import User

logger = logging.getLogger("lanework.notifications")


def _board_url(project: Project) -> str:
    return f"{get_settings().site_url}/project/{project.public_url}/board"


def _ticket_url(project: Project, ticket: Ticket) -> str:
    """The board with this ticket already open."""
    return f"{_board_url(project)}?ticket={quote(ticket.key, safe='')}"


@contextmanager
def _background_session(what: str) -> Iterator[Session]:
    session = get_session_factory()()
    try:
        yield session
    except Exception:
        logger.exception("Could not send the %s notification", what)
    finally:
        session.close()


def _recipients(db: Session, project_id: str, user_ids: Iterable[Optional[str]], actor_id: str) -> List[User]:
    """Project members only, so a notification never carries a project's
    content to someone outside it."""
    stmt = (
        select(User)
        .join(ProjectMember, ProjectMember.user_id == User.id)
        .where(ProjectMember.project_id == project_id, User.id.in_({u for u in user_ids if u}), User.id != actor_id)
    )
    return list(db.scalars(stmt).all())


def _actor_name(db: Session, actor_id: str) -> str:
    actor = db.get(User, actor_id)
    return actor.name if actor else "Someone"


def send_ticket_assigned_notification(ticket_id: str, new_assignee_ids: List[str], actor_id: str) -> None:
    if not is_email_enabled():
        return
    with _background_session("ticket assigned") as db:
        ticket = db.get(Ticket, ticket_id)
        if not ticket:
            return
        project = db.get(Project, ticket.project_id)
        for user in _recipients(db, project.id, {*new_assignee_ids, ticket.report_to_id}, actor_id):
            assigned = user.id in new_assignee_ids
            html, text = render_email(
                recipient_name=user.name,
                headline=f"{ticket.key} {'was assigned to you' if assigned else 'will be reported to you'}",
                intro=f"{_actor_name(db, actor_id)} assigned a ticket in {project.name}.",
                details=[("Ticket", f"{ticket.key} {ticket.title}"), ("Type", ticket.type), ("Priority", ticket.priority)],
                action_url=_ticket_url(project, ticket),
                action_text="Open ticket",
            )
            send_email(to_email=user.email, subject=f"[{ticket.key}] {ticket.title}", html_body=html, text_body=text)


def send_stage_changed_notification(
    ticket_id: str, old_stage_name: str, new_stage_name: str, actor_id: str
) -> None:
    if not is_email_enabled() or old_stage_name == new_stage_name:
        return
    with _background_session("stage changed") as db:
        ticket = db.get(Ticket, ticket_id)
        if not ticket:
            return
        project = db.get(Project, ticket.project_id)
        followers: Set[Optional[str]] = set(
            db.scalars(select(TicketAssignee.user_id).where(TicketAssignee.ticket_id == ticket_id)).all()
        )
        followers |= {ticket.reporter_id, ticket.report_to_id}
        for user in _recipients(db, project.id, followers, actor_id):
            html, text = render_email(
                recipient_name=user.name,
                headline=f"{ticket.key} moved to {new_stage_name}",
                intro=f"{_actor_name(db, actor_id)} moved a ticket you follow in {project.name}.",
                details=[("Ticket", f"{ticket.key} {ticket.title}"), ("From", old_stage_name), ("To", new_stage_name)],
                action_url=_ticket_url(project, ticket),
                action_text="Open ticket",
            )
            send_email(
                to_email=user.email,
                subject=f"[{ticket.key}] moved to {new_stage_name}",
                html_body=html,
                text_body=text,
            )


def send_project_member_added_notification(project_id: str, new_member_id: str, actor_id: str) -> None:
    if not is_email_enabled():
        return
    with _background_session("project member added") as db:
        project = db.get(Project, project_id)
        if not project:
            return
        for user in _recipients(db, project_id, {new_member_id}, actor_id):
            html, text = render_email(
                recipient_name=user.name,
                headline=f"You were added to {project.name}",
                intro=f"{_actor_name(db, actor_id)} added you to a project.",
                details=[("Project", f"{project.name} ({project.key})")],
                action_url=_board_url(project),
                action_text="Open board",
            )
            send_email(
                to_email=user.email, subject=f"You were added to {project.name}", html_body=html, text_body=text
            )


MENTION_PATTERN = re.compile(r"@\[([^\]]+)\]\(user:([A-Za-z0-9_-]+)\)")
MENTION_EXCERPT_LENGTH = 500


def extract_mentioned_user_ids(text: str) -> List[str]:
    """User ids tagged in a comment as `@[Name](user:<id>)`, in order, de-duplicated."""
    return list(dict.fromkeys(user_id for _, user_id in MENTION_PATTERN.findall(text or "")))


def _plain_comment_excerpt(text: str) -> str:
    plain = MENTION_PATTERN.sub(lambda m: f"@{m.group(1)}", text or "")
    plain = re.sub(r"\*\*([^*]+)\*\*", r"\1", plain)
    plain = re.sub(r"\[([^\]]+)\]\((https?://[^\s)]+)\)", r"\1 (\2)", plain)
    if len(plain) > MENTION_EXCERPT_LENGTH:
        plain = plain[: MENTION_EXCERPT_LENGTH - 1].rstrip() + "…"
    return plain


def send_comment_mention_notification(
    ticket_id: str, comment_text: str, mentioned_user_ids: List[str], actor_id: str
) -> None:
    if not is_email_enabled():
        return
    with _background_session("comment mention") as db:
        ticket = db.get(Ticket, ticket_id)
        if not ticket:
            return
        project = db.get(Project, ticket.project_id)
        actor_name = _actor_name(db, actor_id)
        for user in _recipients(db, project.id, mentioned_user_ids, actor_id):
            html, text = render_email(
                recipient_name=user.name,
                headline=f"{actor_name} mentioned you on {ticket.key}",
                intro=f"{actor_name} mentioned you in a comment in {project.name}.",
                quote=_plain_comment_excerpt(comment_text),
                details=[("Ticket", f"{ticket.key} {ticket.title}")],
                action_url=_ticket_url(project, ticket),
                action_text="Open ticket",
            )
            send_email(
                to_email=user.email,
                subject=f"{actor_name} mentioned you on [{ticket.key}]",
                html_body=html,
                text_body=text,
            )
