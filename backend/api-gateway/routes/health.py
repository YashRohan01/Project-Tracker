from fastapi import APIRouter

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check() -> dict:
    """Liveness only. It doesn't touch the database on purpose: the host calls
    this every few seconds, which would keep a free Postgres from ever
    suspending and burn through its monthly hours."""
    return {"status": "ok"}
