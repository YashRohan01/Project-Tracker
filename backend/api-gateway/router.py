from fastapi import APIRouter, Depends

from app.common.deps.auth import get_current_user
from app.modules.attachments.routes import router as attachments_router
from app.modules.auth.routes import router as auth_router
from app.modules.comments.routes import router as comments_router
from app.modules.github.routes import router as github_router
from app.modules.project_attachments.routes import router as project_attachments_router
from app.modules.projects.routes import router as projects_router
from app.modules.stages.routes import router as stages_router
from app.modules.tickets.routes import router as tickets_router
from app.modules.timeline.routes import router as timeline_router
from app.modules.users.routes import router as users_router

api_router = APIRouter()

# How you sign in, so it can't require being signed in. Its account endpoints
# each depend on get_current_user themselves.
api_router.include_router(auth_router, prefix="/auth")

# Everything else needs a signed-in user. Applied here, at the router level, so
# it can't be forgotten on an individual route.
_auth_required = [Depends(get_current_user)]
for _prefix, _router in {
    "/github": github_router,
    "/projects": projects_router,
    "/stages": stages_router,
    "/tickets": tickets_router,
    "/comments": comments_router,
    "/attachments": attachments_router,
    "/project-attachments": project_attachments_router,
    "/timeline": timeline_router,
    "/users": users_router,
}.items():
    api_router.include_router(_router, prefix=_prefix, dependencies=_auth_required)
