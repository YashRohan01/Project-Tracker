from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.common.db.session import get_db
from app.common.deps.auth import get_current_user
from app.common.response.formatter import success_response
from app.modules.github.service import GitHubIntegrationService
from app.modules.users.models import User

router = APIRouter(tags=["GitHub"])


@router.get("/repos")
def list_github_repos(actor: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return success_response(data=GitHubIntegrationService(db).list_repos(actor), message="Repositories retrieved")
