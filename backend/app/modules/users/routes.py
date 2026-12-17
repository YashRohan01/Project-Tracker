from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.db.session import get_db
from app.common.deps.auth import get_current_user
from app.common.response.formatter import success_response
from app.modules.users.models import User
from app.modules.users.schemas import UserPublicUrlUpdate, UserRead
from app.modules.users.service import UserService

router = APIRouter(tags=["Users"])


def get_user_service(db: Session = Depends(get_db)) -> UserService:
    return UserService(db)


@router.get("", response_model=None)
def list_users(service: UserService = Depends(get_user_service)):
    users = service.get_all()
    data = [UserRead.model_validate(u).model_dump(mode="json", by_alias=True) for u in users]
    return success_response(data=data, message="Users retrieved successfully")


@router.get("/{user_id}", response_model=None)
def get_user(user_id: str, service: UserService = Depends(get_user_service)):
    user = service.get_by_id(user_id)
    data = UserRead.model_validate(user).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="User retrieved successfully")


@router.patch("/{user_id}/public-url", response_model=None)
def update_user_public_url(
    user_id: str,
    payload: UserPublicUrlUpdate,
    actor: User = Depends(get_current_user),
    service: UserService = Depends(get_user_service),
):
    user = service.update_public_url(user_id, payload, actor)
    data = UserRead.model_validate(user).model_dump(mode="json", by_alias=True)
    return success_response(data=data, message="Public URL updated successfully")
