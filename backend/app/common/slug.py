import re
from typing import Callable

# Slugs that would collide with a top-level frontend route (e.g. /login,
# /project) if used as a user's public_url, since /<public_url> is the user's
# profile page.
RESERVED_SLUGS = {
    "login", "logout", "signup", "auth", "account", "api", "data", "reports", "settings", "user", "users",
    "project", "projects", "my-work", "health", "docs", "static", "assets",
}


def slugify(value: str) -> str:
    value = value.strip().lower()
    value = re.sub(r"[^a-z0-9]+", "-", value)
    value = value.strip("-")
    return value or "item"


def unique_slug(base: str, exists: Callable[[str], bool]) -> str:
    """Slugify `base` and append a numeric suffix until `exists(candidate)` is False."""
    slug = slugify(base)
    if slug in RESERVED_SLUGS:
        slug = f"{slug}-1"
    candidate = slug
    n = 2
    while exists(candidate):
        candidate = f"{slug}-{n}"
        n += 1
    return candidate
