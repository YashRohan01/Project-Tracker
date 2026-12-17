"""In-memory throttling for sign-in attempts.

Counts live in this process, which fits the single-instance free hosting this
app targets. Running several instances would need a shared store instead.
"""

import threading
import time
from collections import defaultdict, deque

from fastapi import Request

from app.common.errors.exceptions import TooManyRequestsError

_MAX_KEYS = 10_000


class RateLimiter:
    def __init__(self, limit: int, window_seconds: int):
        self.limit = limit
        self.window = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _live_hits(self, key: str, now: float) -> deque[float]:
        hits = self._hits[key]
        while hits and hits[0] <= now - self.window:
            hits.popleft()
        return hits

    def check(self, key: str) -> None:
        """Raises if `key` has used up its attempts. Doesn't count one."""
        with self._lock:
            now = time.monotonic()
            hits = self._live_hits(key, now)
            if len(hits) >= self.limit:
                minutes = max(1, round((hits[0] + self.window - now) / 60))
                raise TooManyRequestsError(f"Too many attempts. Try again in about {minutes} min.")
            if not hits:
                del self._hits[key]

    def hit(self, key: str) -> None:
        with self._lock:
            now = time.monotonic()
            if len(self._hits) >= _MAX_KEYS:
                for stale in [k for k in self._hits if not self._live_hits(k, now)]:
                    del self._hits[stale]
            self._live_hits(key, now).append(now)

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)


def client_ip(request: Request) -> str:
    """The visitor's address. Render sits behind Cloudflare, which always sets
    CF-Connecting-IP itself. Elsewhere that header could be forged, so nothing
    relies on the IP limit alone: failures are also counted per email."""
    return request.headers.get("cf-connecting-ip") or (request.client.host if request.client else "unknown")
