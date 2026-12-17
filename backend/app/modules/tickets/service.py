from typing import Any, Dict, List, Optional, Set

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.common.access import ProjectAccess
from app.common.errors.exceptions import NotFoundError, ValidationError
from app.modules.projects.models import ProjectMember
from app.modules.stages.models import Stage
from app.modules.stages.service import StageService, stage_key
from app.modules.tickets.models import Ticket, TicketAssignee, TicketLink
from app.modules.tickets.schemas import TicketCreate, TicketUpdate
from app.modules.timeline.service import TimelineService

ISSUE_TYPE_LABEL = {"epic": "epic", "story": "story", "task": "task", "bug": "bug", "release": "release"}

# The ticket types each hierarchy field means something for. Changing a
# ticket's type clears the ones its new type doesn't have; everything else
# (comments, attachments, history, assignees, links, ...) stays as it is.
HIERARCHY_FIELD_TYPES = {
    "epic_id": {"story", "task", "bug"},
    "story_id": {"task", "bug"},
    "parent_id": {"story", "task", "bug"},
    "release_id": {"epic"},
}


# What each hierarchy field has to point at (None = any ticket).
PARENT_FIELD_TYPE = {"epic_id": "epic", "story_id": "story", "release_id": "release", "parent_id": None}


def board_owner_id(ticket_type: str, story_id: Optional[str]) -> Optional[str]:
    """Which board a ticket's stage belongs to: a task/bug under a story lives
    on that story's own board, everything else on the project's board (None)."""
    return story_id if ticket_type in ("task", "bug") and story_id else None


class TicketService:
    def __init__(self, db: Session):
        self.db = db
        self.timeline = TimelineService(db)

    def get_all(
        self, project_id: Optional[str] = None, visible_project_ids: Optional[Set[str]] = None
    ) -> List[Ticket]:
        """`visible_project_ids` limits results to those projects."""
        stmt = select(Ticket).order_by(Ticket.created_at.asc())
        if project_id:
            stmt = stmt.where(Ticket.project_id == project_id)
        if visible_project_ids is not None:
            stmt = stmt.where(Ticket.project_id.in_(visible_project_ids))
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, ticket_id: str) -> Ticket:
        ticket = self.db.get(Ticket, ticket_id)
        if not ticket:
            raise NotFoundError(f"Ticket with ID '{ticket_id}' not found.")
        return ticket

    def assert_references_allowed(
        self, project_id: str, changes: Dict[str, Any], access: ProjectAccess, ticket_id: Optional[str] = None
    ) -> None:
        """Every id a ticket is given must point somewhere it may: its parents
        into the same project, its people to that project's members, and its
        links to tickets the actor can open. Otherwise an id from someone
        else's project could be written to or read through this one."""
        for field, expected_type in PARENT_FIELD_TYPE.items():
            parent_id = changes.get(field)
            if not parent_id:
                continue
            parent = self.db.get(Ticket, parent_id)
            if (
                not parent
                or parent.project_id != project_id
                or parent.id == ticket_id
                or (expected_type and parent.type != expected_type)
            ):
                raise ValidationError(f"A ticket's {field[:-3]} must be a {expected_type or 'ticket'} in the same project.")

        stage_id = changes.get("stage_id")
        if stage_id:
            stage = self.db.get(Stage, stage_id)
            if not stage or stage.project_id != project_id:
                raise ValidationError("That stage doesn't belong to this ticket's project.")

        people = set(changes.get("assigned_to_ids") or [])
        if changes.get("report_to_id"):
            people.add(changes["report_to_id"])
        if people:
            stmt = select(ProjectMember.user_id).where(ProjectMember.project_id == project_id)
            if people - set(self.db.scalars(stmt).all()):
                raise ValidationError("Tickets can only be given to members of the project.")

        linked = set(changes.get("linked_ticket_ids") or [])
        if linked:
            rows = self.db.execute(select(Ticket.id, Ticket.project_id).where(Ticket.id.in_(linked))).all()
            if len(rows) != len(linked) or {pid for _, pid in rows} - access.visible_project_ids():
                raise ValidationError("One of the linked tickets wasn't found.")

    def get_assignee_ids(self, ticket_id: str) -> List[str]:
        stmt = select(TicketAssignee.user_id).where(TicketAssignee.ticket_id == ticket_id)
        return list(self.db.scalars(stmt).all())

    def get_assignee_map(self, ticket_ids: List[str]) -> Dict[str, List[str]]:
        if not ticket_ids:
            return {}
        stmt = select(TicketAssignee).where(TicketAssignee.ticket_id.in_(ticket_ids))
        result: Dict[str, List[str]] = {tid: [] for tid in ticket_ids}
        for row in self.db.scalars(stmt).all():
            result.setdefault(row.ticket_id, []).append(row.user_id)
        return result

    def get_linked_ids(self, ticket_id: str) -> List[str]:
        stmt = select(TicketLink.linked_ticket_id).where(TicketLink.ticket_id == ticket_id)
        return list(self.db.scalars(stmt).all())

    def get_linked_map(self, ticket_ids: List[str]) -> Dict[str, List[str]]:
        if not ticket_ids:
            return {}
        stmt = select(TicketLink).where(TicketLink.ticket_id.in_(ticket_ids))
        result: Dict[str, List[str]] = {tid: [] for tid in ticket_ids}
        for row in self.db.scalars(stmt).all():
            result.setdefault(row.ticket_id, []).append(row.linked_ticket_id)
        return result

    def to_read_dict(
        self,
        ticket: Ticket,
        assignee_ids: Optional[List[str]] = None,
        linked_ids: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        if assignee_ids is None:
            assignee_ids = self.get_assignee_ids(ticket.id)
        if linked_ids is None:
            linked_ids = self.get_linked_ids(ticket.id)
        return {
            "id": ticket.id,
            "key": ticket.key,
            "project_id": ticket.project_id,
            "stage_id": ticket.stage_id,
            "type": ticket.type,
            "title": ticket.title,
            "description": ticket.description,
            "priority": ticket.priority,
            "start_date": ticket.start_date,
            "due_date": ticket.due_date,
            "reporter_id": ticket.reporter_id,
            "assigned_to_ids": assignee_ids,
            "report_to_id": ticket.report_to_id,
            "epic_id": ticket.epic_id,
            "story_id": ticket.story_id,
            "parent_id": ticket.parent_id,
            "release_id": ticket.release_id,
            "linked_ticket_ids": linked_ids,
            "story_points": ticket.story_points,
            "created_at": ticket.created_at,
            "updated_at": ticket.updated_at,
            "labels": ticket.labels,
        }

    def list_read_dicts(
        self, project_id: Optional[str] = None, visible_project_ids: Optional[Set[str]] = None
    ) -> List[Dict[str, Any]]:
        tickets = self.get_all(project_id, visible_project_ids)
        ids = [t.id for t in tickets]
        assignee_map = self.get_assignee_map(ids)
        linked_map = self.get_linked_map(ids)
        return [self.to_read_dict(t, assignee_map.get(t.id, []), linked_map.get(t.id, [])) for t in tickets]

    def _next_key(self, project_id: str, project_key: str) -> str:
        # Use the highest existing number, not the row count: deleting a ticket
        # leaves a gap, and count + 1 would then collide with an existing key.
        prefix = f"{project_key}-"
        keys = self.db.scalars(select(Ticket.key).where(Ticket.project_id == project_id)).all()
        highest = 0
        for key in keys:
            suffix = key[len(prefix):] if key.startswith(prefix) else ""
            if suffix.isdigit():
                highest = max(highest, int(suffix))
        return f"{prefix}{highest + 1}"

    def _set_assignees(self, ticket_id: str, user_ids: List[str]) -> None:
        self.db.query(TicketAssignee).filter(TicketAssignee.ticket_id == ticket_id).delete()
        seen = set()
        for user_id in user_ids:
            if user_id in seen:
                continue
            seen.add(user_id)
            self.db.add(TicketAssignee(ticket_id=ticket_id, user_id=user_id))

    def _set_links(self, ticket_id: str, linked_ids: List[str]) -> None:
        # Links are symmetric: clear this ticket's old links on both sides, then
        # write both directions for the new set so each side's list stays in sync.
        old_links = self.get_linked_ids(ticket_id)
        for other_id in old_links:
            self.db.query(TicketLink).filter(
                or_(
                    (TicketLink.ticket_id == ticket_id) & (TicketLink.linked_ticket_id == other_id),
                    (TicketLink.ticket_id == other_id) & (TicketLink.linked_ticket_id == ticket_id),
                )
            ).delete(synchronize_session=False)

        seen = set()
        for other_id in linked_ids:
            if other_id == ticket_id or other_id in seen:
                continue
            seen.add(other_id)
            self.db.add(TicketLink(ticket_id=ticket_id, linked_ticket_id=other_id))
            self.db.add(TicketLink(ticket_id=other_id, linked_ticket_id=ticket_id))

    def create(self, payload: TicketCreate, project_key: str, actor_id: str) -> Ticket:
        ticket = self._insert_with_unique_key(payload, project_key, actor_id)

        self._set_assignees(ticket.id, payload.assigned_to_ids)
        if payload.linked_ticket_ids:
            self._set_links(ticket.id, payload.linked_ticket_ids)

        self.timeline.record(
            ticket_id=ticket.id,
            type="created",
            actor_id=actor_id,
            details=f"created this {ISSUE_TYPE_LABEL.get(ticket.type, ticket.type)}",
        )
        self.db.commit()
        self.db.refresh(ticket)
        return ticket

    def _insert_with_unique_key(self, payload: TicketCreate, project_key: str, actor_id: str) -> Ticket:
        # Two concurrent creates can compute the same next key; retry on the
        # unique-key conflict so the loser picks up the new highest number.
        for attempt in range(3):
            ticket = self._build_ticket(payload, project_key, actor_id)
            self.db.add(ticket)
            try:
                self.db.flush()
                return ticket
            except IntegrityError:
                self.db.rollback()
                if attempt == 2:
                    raise
        raise RuntimeError("unreachable")

    def _build_ticket(self, payload: TicketCreate, project_key: str, actor_id: str) -> Ticket:
        return Ticket(
            key=self._next_key(payload.project_id, project_key),
            project_id=payload.project_id,
            stage_id=payload.stage_id,
            type=payload.type,
            title=payload.title,
            description=payload.description,
            priority=payload.priority,
            start_date=payload.start_date,
            due_date=payload.due_date,
            reporter_id=actor_id,
            report_to_id=payload.report_to_id,
            epic_id=payload.epic_id,
            story_id=payload.story_id,
            parent_id=payload.parent_id,
            release_id=payload.release_id,
            story_points=payload.story_points,
            labels=payload.labels,
        )

    def update(self, ticket_id: str, payload: TicketUpdate, actor_id: str) -> Ticket:
        ticket = self.get_by_id(ticket_id)
        update_data = payload.model_dump(exclude_unset=True, exclude={"note"})

        new_type = update_data.get("type") or ticket.type
        if new_type != ticket.type:
            for field, types in HIERARCHY_FIELD_TYPES.items():
                if new_type not in types:
                    update_data[field] = None

        # A new type or parent story can put the ticket on a different board;
        # it then takes that board's same-named stage (else its first one).
        new_owner = board_owner_id(new_type, update_data.get("story_id", ticket.story_id))
        if "stage_id" not in update_data and new_owner != board_owner_id(ticket.type, ticket.story_id):
            target = self._matching_stage(ticket.project_id, new_owner, ticket.stage_id)
            if target:
                update_data["stage_id"] = target

        if "stage_id" in update_data and update_data["stage_id"] != ticket.stage_id:
            from_stage = self.db.get(Stage, ticket.stage_id)
            to_stage = self.db.get(Stage, update_data["stage_id"])
            if from_stage and to_stage and stage_key(from_stage.name) != stage_key(to_stage.name):
                self.timeline.record(
                    ticket_id=ticket.id,
                    type="stage_change",
                    actor_id=actor_id,
                    details=f"moved from {from_stage.name} to {to_stage.name}",
                )

        new_assignee_ids = update_data.pop("assigned_to_ids", None)
        new_linked_ids = update_data.pop("linked_ticket_ids", None)
        changed_fields = [f for f in update_data if getattr(ticket, f) != update_data[f]]
        for field, value in update_data.items():
            setattr(ticket, field, value)

        if new_assignee_ids is not None:
            current_ids = set(self.get_assignee_ids(ticket.id))
            if set(new_assignee_ids) != current_ids:
                changed_fields.append("assigned_to_ids")
                self._set_assignees(ticket.id, new_assignee_ids)

        if new_linked_ids is not None:
            current_links = set(self.get_linked_ids(ticket.id))
            if set(new_linked_ids) != current_links:
                changed_fields.append("linked_ticket_ids")
                self._set_links(ticket.id, new_linked_ids)

        if changed_fields:
            other_fields = [f for f in changed_fields if f != "stage_id"]
            if other_fields:
                details = payload.note or f"updated {', '.join(other_fields)}"
                self.timeline.record(
                    ticket_id=ticket.id, type="field_edit", actor_id=actor_id, details=details
                )

        self.db.commit()
        self.db.refresh(ticket)
        return ticket

    def _matching_stage(self, project_id: str, owner_id: Optional[str], current_stage_id: str) -> Optional[str]:
        stage_service = StageService(self.db)
        board = (
            stage_service.get_or_seed_for_ticket(project_id, owner_id, commit=False)
            if owner_id
            else stage_service.get_all(project_id, owner_ticket_id=None)
        )
        if not board:
            return None
        current = self.db.get(Stage, current_stage_id)
        if current:
            same_name = next((s for s in board if stage_key(s.name) == stage_key(current.name)), None)
            if same_name:
                return same_name.id
        return board[0].id

    def delete(self, ticket_id: str) -> None:
        ticket = self.get_by_id(ticket_id)
        self.db.delete(ticket)
        self.db.commit()
