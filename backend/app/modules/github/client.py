"""Thin synchronous GitHub REST client, acting with one person's read-only token."""

import logging
from typing import Any, Optional

import httpx

logger = logging.getLogger("lanework.github.client")

API_BASE = "https://api.github.com"
REQUEST_TIMEOUT = 20.0


class GitHubApiError(Exception):
    def __init__(self, message: str, status_code: Optional[int] = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class GitHubClient:
    """`repo` is always "owner/name", checked by schemas before it gets here."""

    def __init__(self, token: str):
        self._token = token

    def _get(self, path: str, params: Optional[dict[str, Any]] = None) -> Any:
        try:
            resp = httpx.get(
                f"{API_BASE}{path}",
                params=params,
                headers={
                    "Authorization": f"Bearer {self._token}",
                    "Accept": "application/vnd.github+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                },
                timeout=REQUEST_TIMEOUT,
                follow_redirects=True,  # renamed repositories
            )
        except httpx.HTTPError as exc:
            raise GitHubApiError("GitHub couldn't be reached. Try again in a moment.") from exc
        if resp.status_code >= 400:
            try:
                detail = resp.json().get("message", "")
            except ValueError:
                detail = ""
            logger.warning("GitHub GET %s -> %s: %s", path, resp.status_code, detail)
            raise GitHubApiError(f"{detail or 'request failed'} ({resp.status_code})", resp.status_code)
        return resp.json()

    def get_login(self) -> str:
        return self._get("/user")["login"]

    def list_repos(self) -> list[dict]:
        """The repositories the token can read, most recently updated first."""
        return self._get("/user/repos", {"sort": "updated", "per_page": 100})

    def get_repo(self, repo: str) -> Optional[dict]:
        try:
            return self._get(f"/repos/{repo}")
        except GitHubApiError as exc:
            if exc.status_code == 404:
                return None
            raise

    def list_open_pull_requests(self, repo: str) -> list[dict]:
        return self._get(
            f"/repos/{repo}/pulls", {"state": "open", "sort": "updated", "direction": "desc", "per_page": 30}
        )

    def list_commits(self, repo: str, sha: Optional[str] = None) -> list[dict]:
        """The latest 100 commits on `sha`; the default branch when omitted."""
        params: dict[str, Any] = {"per_page": 100}
        if sha:
            params["sha"] = sha
        return self._get(f"/repos/{repo}/commits", params)

    def list_branches(self, repo: str, max_pages: int = 3) -> list[dict]:
        branches: list[dict] = []
        for page in range(1, max_pages + 1):
            batch = self._get(f"/repos/{repo}/branches", {"per_page": 100, "page": page})
            branches.extend(batch)
            if len(batch) < 100:
                break
        return branches

    def search_commits(self, repo: str, text: str) -> list[dict]:
        """Searches the whole history, but GitHub only indexes the default branch."""
        data = self._get(
            "/search/commits",
            {"q": f'"{text}" repo:{repo}', "per_page": 30, "sort": "committer-date", "order": "desc"},
        )
        return data.get("items") or []
