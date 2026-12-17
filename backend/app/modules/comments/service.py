from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.common.errors.exceptions import NotFoundError, ValidationError
from app.modules.comments.models import Comment, CommentReaction
from app.modules.comments.schemas import REACTION_EMOJIS, CommentCreate
from app.modules.tickets.models import Ticket
from app.modules.timeline.service import TimelineService


class CommentService:
    def __init__(self, db: Session):
        self.db = db
        self.timeline = TimelineService(db)

    def get_all(
        self, ticket_id: Optional[str] = None, visible_project_ids: Optional[Set[str]] = None
    ) -> List[Comment]:
        """`visible_project_ids` limits results to tickets in those projects."""
        stmt = select(Comment).order_by(Comment.created_at.asc())
        if ticket_id:
            stmt = stmt.where(Comment.ticket_id == ticket_id)
        if visible_project_ids is not None:
            stmt = stmt.join(Ticket, Ticket.id == Comment.ticket_id).where(
                Ticket.project_id.in_(visible_project_ids)
            )
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, comment_id: str) -> Comment:
        comment = self.db.get(Comment, comment_id)
        if not comment:
            raise NotFoundError(f"Comment with ID '{comment_id}' not found.")
        return comment

    def get_reaction_map(self, comment_ids: List[str]) -> Dict[str, List[Dict[str, Any]]]:
        """comment_id -> [{emoji, user_ids}], each emoji in the order it was first used."""
        result: Dict[str, List[Dict[str, Any]]] = {cid: [] for cid in comment_ids}
        if not comment_ids:
            return result
        stmt = (
            select(CommentReaction)
            .where(CommentReaction.comment_id.in_(comment_ids))
            .order_by(CommentReaction.created_at.asc())
        )
        groups: Dict[str, Dict[str, List[str]]] = {}
        for row in self.db.scalars(stmt).all():
            groups.setdefault(row.comment_id, {}).setdefault(row.emoji, []).append(row.user_id)
        for cid, by_emoji in groups.items():
            result[cid] = [{"emoji": emoji, "user_ids": user_ids} for emoji, user_ids in by_emoji.items()]
        return result

    def to_read_dict(self, comment: Comment, reactions: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
        if reactions is None:
            reactions = self.get_reaction_map([comment.id])[comment.id]
        return {
            "id": comment.id,
            "ticket_id": comment.ticket_id,
            "author_id": comment.author_id,
            "parent_id": comment.parent_id,
            "text": comment.text,
            "format": comment.format,
            "created_at": comment.created_at,
            "edited_at": comment.edited_at,
            "reactions": reactions,
        }

    def list_read_dicts(
        self, ticket_id: Optional[str] = None, visible_project_ids: Optional[Set[str]] = None
    ) -> List[Dict[str, Any]]:
        comments = self.get_all(ticket_id, visible_project_ids)
        reaction_map = self.get_reaction_map([c.id for c in comments])
        return [self.to_read_dict(c, reaction_map.get(c.id, [])) for c in comments]

    def create(self, payload: CommentCreate, actor_id: str) -> Comment:
        parent_id = None
        if payload.parent_id:
            parent = self.db.get(Comment, payload.parent_id)
            if not parent or parent.ticket_id != payload.ticket_id:
                raise ValidationError("You can only reply to a comment on the same ticket.")
            parent_id = parent.id

        comment = Comment(
            ticket_id=payload.ticket_id,
            author_id=actor_id,
            parent_id=parent_id,
            text=payload.text,
            format=payload.format,
        )
        self.db.add(comment)
        self.db.flush()

        self.timeline.record(
            ticket_id=comment.ticket_id, type="comment", actor_id=actor_id, details=comment.text
        )
        self.db.commit()
        self.db.refresh(comment)
        return comment

    def update_text(self, comment: Comment, text: str) -> Comment:
        if text != comment.text:
            comment.text = text
            # Edits are written in the Markdown editor.
            comment.format = "markdown"
            comment.edited_at = datetime.now(timezone.utc)
            self.db.commit()
            self.db.refresh(comment)
        return comment

    def add_reaction(self, comment: Comment, user_id: str, emoji: str) -> None:
        """One reaction per person per comment: picking a different one means
        removing the current one first."""
        if emoji not in REACTION_EMOJIS:
            raise ValidationError("That reaction isn't available.")
        mine = self.db.scalars(
            select(CommentReaction.emoji).where(
                CommentReaction.comment_id == comment.id, CommentReaction.user_id == user_id
            )
        ).all()
        if mine and emoji not in mine:
            raise ValidationError("You've already reacted to this comment. Remove your reaction to pick another.")
        if not mine:
            self.db.add(CommentReaction(comment_id=comment.id, user_id=user_id, emoji=emoji))
            try:
                self.db.commit()
            except IntegrityError:
                # A double-click raced us to it; the reaction is there either way.
                self.db.rollback()

    def remove_reaction(self, comment: Comment, user_id: str, emoji: str) -> None:
        reaction = self.db.get(CommentReaction, (comment.id, user_id, emoji))
        if reaction:
            self.db.delete(reaction)
            self.db.commit()
