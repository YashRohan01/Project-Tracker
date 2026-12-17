"""Shows a linked repository's pull requests and the commits that mention a ticket.

Each person connects their own read-only token (Settings). A project uses the
token of whoever linked its repository, so linking is what shares that one
repository's activity with the project's other members; nobody else's
repositories are ever reachable through it.
"""

import logging
import re
import threading
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.common.errors.exceptions import ConflictError, NotFoundError
from app.common.security.secrets_box import decrypt
from app.modules.github.client import GitHubApiError, GitHubClient
from app.modules.projects.models import Project
from app.modules.tickets.models import Ticket
from app.modules.users.models import User

logger = logging.getLogger("lanework.github.service")

# A ticket is referenced by writing its key anywhere in a commit message:
# "WEB-12: fix login" or "fix login (WEB-12, WEB-13)".
_TICKET_KEY_RE = re.compile(r"(?<![A-Za-z0-9-])([A-Za-z][A-Za-z0-9]{1,9}-\d+)(?![A-Za-z0-9-])")

# Commits that mention any ticket key, found in the latest commits of a branch
# head, keyed by (repo, head sha). The history behind a sha never changes, so an
# entry never goes stale and only branches that moved cost another API call.
_SCAN_CACHE: "OrderedDict[tuple[str, str], list[dict[str, Any]]]" = OrderedDict()
_SCAN_CACHE_SIZE = 500
_SCAN_LOCK = threading.Lock()


def _ticket_keys_in(message: str) -> list[str]:
    return list(dict.fromkeys(k.upper() for k in _TICKET_KEY_RE.findall(message or "")))


def _map_pr(pr: dict[str, Any]) -> dict[str, Any]:
    user = pr.get("user") or {}
    return {
        "number": pr.get("number"),
        "title": pr.get("title") or "",
        "url": pr.get("html_url") or "",
        "author": user.get("login") or "",
        "authorAvatarUrl": user.get("avatar_url"),
        "createdAt": pr.get("created_at"),
        "updatedAt": pr.get("updated_at"),
        "draft": bool(pr.get("draft")),
        "headRef": (pr.get("head") or {}).get("ref"),
        "baseRef": (pr.get("base") or {}).get("ref"),
    }


def _map_commit(item: dict[str, Any], repo: str) -> dict[str, Any]:
    sha = item["sha"]
    commit = item.get("commit") or {}
    author = commit.get("author") or {}
    message = commit.get("message") or ""
    return {
        "sha": sha,
        "shortSha": sha[:7],
        "message": message.split("\n", 1)[0].strip(),
        "url": item.get("html_url") or f"https://github.com/{repo}/commit/{sha}",
        "author": author.get("name") or (item.get("author") or {}).get("login") or "",
        "authoredAt": author.get("date"),
        "ticketKeys": _ticket_keys_in(message),
    }


def client_for(user: Optional[User]) -> Optional[GitHubClient]:
    token = decrypt(user.github_token_encrypted) if user and user.github_token_encrypted else None
    return GitHubClient(token) if token else None


class GitHubIntegrationService:
    def __init__(self, db: Session):
        self.db = db

    def _own_client(self, user: User) -> GitHubClient:
        client = client_for(user)
        if not client:
            raise ConflictError("Connect GitHub in Settings first.")
        return client

    def _project_client(self, project: Project) -> tuple[GitHubClient, str]:
        if not project.github_repo:
            raise NotFoundError("This project has no linked GitHub repository.")
        linked_by = self.db.get(User, project.github_linked_by_id) if project.github_linked_by_id else None
        client = client_for(linked_by)
        if not client:
            raise ConflictError(
                "The GitHub token this repository was linked with is gone. Reconnect GitHub in Settings, "
                "then link the repository again."
            )
        return client, project.github_repo

    def list_repos(self, user: User) -> list[dict[str, Any]]:
        try:
            repos = self._own_client(user).list_repos()
        except GitHubApiError as exc:
            raise ConflictError(f"Could not list repositories: {exc.message}") from exc
        return [
            {
                "fullName": r["full_name"],
                "private": bool(r.get("private")),
                "description": r.get("description"),
                "updatedAt": r.get("updated_at"),
            }
            for r in repos
        ]

    def resolve_repo(self, user: User, repo: str) -> str:
        """The repository's exact "owner/name", once `user`'s token can read it."""
        try:
            found = self._own_client(user).get_repo(repo)
        except GitHubApiError as exc:
            raise ConflictError(f"Could not look up the repository: {exc.message}") from exc
        if not found:
            raise NotFoundError(f"'{repo}' wasn't found, or your token can't read it.")
        return found["full_name"]

    def list_open_prs(self, project: Project) -> list[dict[str, Any]]:
        client, repo = self._project_client(project)
        try:
            return [_map_pr(pr) for pr in client.list_open_pull_requests(repo)]
        except GitHubApiError as exc:
            raise ConflictError(f"Could not load pull requests: {exc.message}") from exc

    def _scan(self, client: GitHubClient, repo: str, head_sha: Optional[str]) -> list[dict[str, Any]]:
        key = (repo, head_sha) if head_sha else None
        if key:
            with _SCAN_LOCK:
                if key in _SCAN_CACHE:
                    _SCAN_CACHE.move_to_end(key)
                    return _SCAN_CACHE[key]
        mapped = (_map_commit(item, repo) for item in client.list_commits(repo, sha=head_sha))
        tagged = [c for c in mapped if c["ticketKeys"]]
        if key:
            with _SCAN_LOCK:
                _SCAN_CACHE[key] = tagged
                while len(_SCAN_CACHE) > _SCAN_CACHE_SIZE:
                    _SCAN_CACHE.popitem(last=False)
        return tagged

    def list_ticket_commits(self, project: Project, ticket: Ticket) -> list[dict[str, Any]]:
        client, repo = self._project_client(project)
        found: list[dict[str, Any]] = []
        try:
            found += [_map_commit(item, repo) for item in client.search_commits(repo, ticket.key)]
        except GitHubApiError as exc:
            logger.warning("Commit search failed: %s", exc.message)

        # Search misses unmerged work, which is the usual case while a ticket is
        # in progress, so look at every branch's recent commits too.
        try:
            heads: list[Optional[str]] = list({b["commit"]["sha"] for b in client.list_branches(repo)})
        except GitHubApiError as exc:
            raise ConflictError(f"Could not load commits: {exc.message}") from exc
        failures: list[str] = []
        with ThreadPoolExecutor(max_workers=8) as pool:
            for future in [pool.submit(self._scan, client, repo, head) for head in heads]:
                try:
                    found += future.result()
                except GitHubApiError as exc:
                    failures.append(exc.message)
        if failures and len(failures) == len(heads):
            raise ConflictError(f"Could not load commits: {failures[0]}")

        by_sha = {c["sha"]: c for c in found if ticket.key.upper() in c["ticketKeys"]}
        return sorted(by_sha.values(), key=lambda c: c["authoredAt"] or "", reverse=True)
