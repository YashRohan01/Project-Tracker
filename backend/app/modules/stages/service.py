from typing import List, Optional, Set

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.common.errors.exceptions import NotFoundError
from app.modules.stages.models import Stage
from app.modules.stages.schemas import StageCreate, StageUpdate


def stage_key(name: str) -> str:
    """Stages on different boards are matched by name, ignoring case and stray spaces."""
    return name.strip().lower()


class StageService:
    def __init__(self, db: Session):
        self.db = db

    def get_all(
        self,
        project_id: Optional[str] = None,
        owner_ticket_id: Optional[str] = None,
        visible_project_ids: Optional[Set[str]] = None,
        all_boards: bool = False,
    ) -> List[Stage]:
        """Stages of one board: the project's own (owner_ticket_id None) or a
        story's/epic's. `all_boards` returns every board's stages instead.
        `visible_project_ids` limits results to those projects."""
        stmt = select(Stage).order_by(Stage.order.asc())
        if not all_boards:
            stmt = stmt.where(Stage.owner_ticket_id == owner_ticket_id)
        if project_id:
            stmt = stmt.where(Stage.project_id == project_id)
        if visible_project_ids is not None:
            stmt = stmt.where(Stage.project_id.in_(visible_project_ids))
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, stage_id: str) -> Stage:
        stage = self.db.get(Stage, stage_id)
        if not stage:
            raise NotFoundError(f"Stage with ID '{stage_id}' not found.")
        return stage

    def get_or_seed_for_ticket(self, project_id: str, owner_ticket_id: str, commit: bool = True) -> List[Stage]:
        """A story's/epic's own board reuses the project's stage names as a
        starting point the first time it's opened, then is managed
        independently from then on — except that stages later added to the
        project's board are added to it too (see Stage.owner_ticket_id)."""
        existing = self.get_all(project_id, owner_ticket_id)
        if existing:
            return existing
        project_stages = self.get_all(project_id, owner_ticket_id=None)
        seeded = [
            Stage(project_id=project_id, owner_ticket_id=owner_ticket_id, name=s.name, order=s.order)
            for s in project_stages
        ]
        self.db.add_all(seeded)
        if commit:
            self.db.commit()
        else:
            # Sessions don't autoflush, and the query below has to see them.
            self.db.flush()
        return self.get_all(project_id, owner_ticket_id)

    def create(self, payload: StageCreate) -> Stage:
        siblings = self.get_all(payload.project_id, payload.owner_ticket_id)
        idx = payload.insert_index
        if idx is None or idx < 0 or idx > len(siblings):
            idx = len(siblings)

        for stage in siblings:
            if stage.order >= idx:
                stage.order += 1

        stage = Stage(project_id=payload.project_id, owner_ticket_id=payload.owner_ticket_id, name=payload.name, order=idx)
        self.db.add(stage)
        self.db.flush()
        if payload.owner_ticket_id is None:
            # Stages can only be added on the project's own board, so every
            # story board already seeded from it gets the new stage too —
            # otherwise its tasks/bugs could never be moved there.
            self.add_missing_to_story_boards(payload.project_id, only_keys={stage_key(payload.name)})
        self.db.commit()
        self.db.refresh(stage)
        return stage

    def add_missing_to_story_boards(self, project_id: str, only_keys: Optional[Set[str]] = None) -> int:
        """Copies each project-board stage that a story's own board doesn't have
        (by name) onto that board, just before the next project stage the board
        does have, else at its end. `only_keys` limits it to those stage names.
        Doesn't commit; returns how many stages were added."""
        project_stages = self.get_all(project_id, owner_ticket_id=None)
        owner_ids = self.db.scalars(
            select(Stage.owner_ticket_id)
            .where(Stage.project_id == project_id, Stage.owner_ticket_id.is_not(None))
            .distinct()
        ).all()
        added = 0
        for owner_id in owner_ids:
            board = self.get_all(project_id, owner_id)
            for i, project_stage in enumerate(project_stages):
                key = stage_key(project_stage.name)
                if only_keys is not None and key not in only_keys:
                    continue
                by_key = {stage_key(s.name): s for s in board}
                if key in by_key:
                    continue
                next_on_board = next(
                    (by_key[stage_key(p.name)] for p in project_stages[i + 1:] if stage_key(p.name) in by_key),
                    None,
                )
                if next_on_board is not None:
                    position = next_on_board.order
                    for s in board:
                        if s.order >= position:
                            s.order += 1
                else:
                    position = max((s.order for s in board), default=-1) + 1
                copy = Stage(project_id=project_id, owner_ticket_id=owner_id, name=project_stage.name, order=position)
                self.db.add(copy)
                board.append(copy)
                added += 1
        self.db.flush()
        return added

    def update(self, stage_id: str, payload: StageUpdate) -> Stage:
        stage = self.get_by_id(stage_id)
        update_data = payload.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(stage, field, value)
        self.db.commit()
        self.db.refresh(stage)
        return stage

    def delete(self, stage_id: str) -> None:
        stage = self.get_by_id(stage_id)
        self.db.delete(stage)
        self.db.commit()

    def reorder(self, project_id: str, ordered_stage_ids: List[str], owner_ticket_id: Optional[str] = None) -> List[Stage]:
        stages = self.get_all(project_id, owner_ticket_id)
        by_id = {s.id: s for s in stages}
        for idx, stage_id in enumerate(ordered_stage_ids):
            stage = by_id.get(stage_id)
            if stage:
                stage.order = idx
        self.db.commit()
        return self.get_all(project_id, owner_ticket_id)
