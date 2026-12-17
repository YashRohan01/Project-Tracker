from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.common.access import ProjectAccess, get_project_access
from app.common.db.session import get_db
from app.common.errors.exceptions import ValidationError
from app.common.response.formatter import success_response
from app.modules.stages.schemas import StageCreate, StageRead, StageReorder, StageUpdate
from app.modules.stages.service import StageService
from app.modules.tickets.models import Ticket

router = APIRouter(tags=["Stages"])


def get_stage_service(db: Session = Depends(get_db)) -> StageService:
    return StageService(db)


def _assert_owner_in_project(db: Session, owner_ticket_id: Optional[str], project_id: str) -> None:
    if not owner_ticket_id:
        return
    owner = db.get(Ticket, owner_ticket_id)
    if not owner or owner.project_id != project_id:
        raise ValidationError("That ticket doesn't belong to this project.")


@router.get("", response_model=None)
def list_stages(
    project_id: Optional[str] = Query(default=None, alias="projectId"),
    owner_ticket_id: Optional[str] = Query(default=None, alias="ownerTicketId"),
    seed_for_ticket: bool = Query(default=False, alias="seedForTicket"),
    # Every board's stages (project boards and story/epic boards) in one call,
    # for the app's full data load and its background refresh.
    all_boards: bool = Query(default=False, alias="allBoards"),
    db: Session = Depends(get_db),
    access: ProjectAccess = Depends(get_project_access),
    service: StageService = Depends(get_stage_service),
):
    if project_id:
        access.assert_member(project_id)
    if seed_for_ticket and project_id and owner_ticket_id:
        # Seeding writes rows, so the board it's for must really be this project's.
        _assert_owner_in_project(db, owner_ticket_id, project_id)
        stages = service.get_or_seed_for_ticket(project_id, owner_ticket_id)
    else:
        stages = service.get_all(
            project_id,
            owner_ticket_id,
            visible_project_ids=access.visible_project_ids(),
            all_boards=all_boards,
        )
    data = [StageRead.model_validate(s).model_dump(mode="json", by_alias=True) for s in stages]
    return success_response(data=data, message="Stages retrieved successfully")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=None)
def create_stage(
    payload: StageCreate,
    access: ProjectAccess = Depends(get_project_access),
    service: StageService = Depends(get_stage_service),
):
    access.assert_member(payload.project_id)
    _assert_owner_in_project(service.db, payload.owner_ticket_id, payload.project_id)
    stage = service.create(payload)
    data = StageRead.model_validate(stage).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Stage created successfully")


@router.post("/reorder", response_model=None)
def reorder_stages(
    payload: StageReorder,
    access: ProjectAccess = Depends(get_project_access),
    service: StageService = Depends(get_stage_service),
):
    access.assert_member(payload.project_id)
    stages = service.reorder(payload.project_id, payload.ordered_stage_ids, payload.owner_ticket_id)
    data = [StageRead.model_validate(s).model_dump(mode="json", by_alias=True) for s in stages]
    return success_response(data=data, message="Stages reordered successfully")


@router.patch("/{stage_id}", response_model=None)
def update_stage(
    stage_id: str,
    payload: StageUpdate,
    access: ProjectAccess = Depends(get_project_access),
    service: StageService = Depends(get_stage_service),
):
    stage = service.get_by_id(stage_id)
    access.assert_member(stage.project_id, missing="Stage not found.")
    stage = service.update(stage_id, payload)
    data = StageRead.model_validate(stage).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Stage updated successfully")


@router.delete("/{stage_id}", response_model=None)
def delete_stage(
    stage_id: str,
    access: ProjectAccess = Depends(get_project_access),
    service: StageService = Depends(get_stage_service),
):
    stage = service.get_by_id(stage_id)
    access.assert_member(stage.project_id, missing="Stage not found.")
    service.delete(stage_id)
    return success_response(data=None, message="Stage deleted successfully")
