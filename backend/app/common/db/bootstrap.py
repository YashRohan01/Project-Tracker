"""Creates any missing tables at startup. It never changes existing ones: a
column added to a model later needs its own ALTER TABLE on live databases."""

from app.common.db.base import Base
from app.common.db.session import get_engine

# Imported so every model registers on Base.metadata before create_all().
import app.modules.attachments.models  # noqa: F401
import app.modules.auth.models  # noqa: F401
import app.modules.comments.models  # noqa: F401
import app.modules.project_attachments.models  # noqa: F401
import app.modules.projects.models  # noqa: F401
import app.modules.stages.models  # noqa: F401
import app.modules.tickets.models  # noqa: F401
import app.modules.timeline.models  # noqa: F401
import app.modules.users.models  # noqa: F401


def init_db() -> None:
    Base.metadata.create_all(bind=get_engine())
