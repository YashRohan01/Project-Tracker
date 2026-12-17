from typing import List, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.common.errors.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.common.slug import RESERVED_SLUGS, slugify, unique_slug
from app.modules.users.models import User
from app.modules.users.schemas import UserPublicUrlUpdate


class UserService:
    def __init__(self, db: Session):
        self.db = db

    def get_all(self) -> List[User]:
        stmt = select(User).order_by(User.name.asc())
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, user_id: str) -> User:
        user = self.db.get(User, user_id)
        if not user:
            raise NotFoundError(f"User with ID '{user_id}' not found.")
        return user

    def find_by_id(self, user_id: str) -> Optional[User]:
        return self.db.get(User, user_id)

    def generate_public_url(self, name: str) -> str:
        def exists(candidate: str) -> bool:
            return self.db.scalar(select(User.id).where(User.public_url == candidate)) is not None

        return unique_slug(name, exists)

    def update_public_url(self, target_user_id: str, payload: UserPublicUrlUpdate, actor: User) -> User:
        target = self.get_by_id(target_user_id)
        if target.id != actor.id:
            raise ForbiddenError("You can only change your own public URL.")

        new_slug = slugify(payload.public_url)
        if new_slug in RESERVED_SLUGS:
            raise ValidationError(f"'{new_slug}' is a reserved URL and can't be used.")

        conflict = self.db.scalar(
            select(User).where(func.lower(User.public_url) == new_slug, User.id != target.id)
        )
        if conflict:
            raise ConflictError(f"The URL '{new_slug}' is already taken.")

        target.public_url = new_slug
        self.db.commit()
        self.db.refresh(target)
        return target
