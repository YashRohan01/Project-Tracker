import pytest

from app.common.security.middleware import MAX_REQUEST_BYTES
from app.modules.github.client import GitHubClient

FILE = "data:text/plain;base64,aGVsbG8="


def make_project(browser, key="WEB", members=()):
    project = browser.ok("POST", "/projects", {"name": f"{key} project", "key": key, "memberIds": list(members)})
    stage = browser.ok("GET", f"/stages?projectId={project['id']}")[0]
    return project, stage


def make_ticket(browser, project, stage, **extra):
    body = {"projectId": project["id"], "stageId": stage["id"], "type": "task", "title": "T"}
    return browser.ok("POST", "/tickets", body | extra)


@pytest.fixture
def anas(ana):
    project, stage = make_project(ana)
    ticket = make_ticket(ana, project, stage)
    return {
        "project": project,
        "stage": stage,
        "ticket": ticket,
        "comment": ana.ok("POST", "/comments", {"ticketId": ticket["id"], "text": "private"}),
        "file": ana.ok("POST", "/attachments", {"ticketId": ticket["id"], "name": "f", "sizeBytes": 1, "dataUrl": FILE}),
        "doc": ana.ok(
            "POST",
            "/project-attachments",
            {"projectId": project["id"], "title": "d", "fileName": "d.txt", "sizeBytes": 1, "dataUrl": FILE},
        ),
    }


def test_outsiders_see_nothing_in_any_list(ben, anas):
    for path in ("projects", "stages?allBoards=true", "tickets", "comments", "attachments", "project-attachments", "timeline"):
        assert ben.ok("GET", f"/{path}") == [], path


def test_outsiders_cannot_reach_anything_by_id(ana, ben, anas):
    p, s, t, c, f, d = (anas[k]["id"] for k in ("project", "stage", "ticket", "comment", "file", "doc"))
    attempts = [
        ("GET", f"/projects/{p}", None),
        ("GET", f"/projects/resolve/{anas['project']['publicUrl']}", None),
        ("PATCH", f"/projects/{p}", {"name": "mine now"}),
        ("DELETE", f"/projects/{p}", None),
        ("POST", f"/projects/{p}/members", {"userId": ben.user_id}),
        ("GET", f"/projects/{p}/github/pulls", None),
        ("PUT", f"/projects/{p}/github", {"repo": "a/b"}),
        ("DELETE", f"/projects/{p}/github", None),
        ("GET", f"/stages?projectId={p}", None),
        ("POST", "/stages", {"projectId": p, "name": "x"}),
        ("POST", "/stages/reorder", {"projectId": p, "orderedStageIds": []}),
        ("PATCH", f"/stages/{s}", {"name": "x"}),
        ("DELETE", f"/stages/{s}", None),
        ("GET", f"/tickets?project_id={p}", None),
        ("POST", "/tickets", {"projectId": p, "stageId": s, "type": "task", "title": "x"}),
        ("GET", f"/tickets/{t}", None),
        ("GET", f"/tickets/{t}/github/commits", None),
        ("PATCH", f"/tickets/{t}", {"title": "x"}),
        ("DELETE", f"/tickets/{t}", None),
        ("POST", "/comments", {"ticketId": t, "text": "x"}),
        ("PATCH", f"/comments/{c}", {"text": "x"}),
        ("POST", f"/comments/{c}/reactions", {"emoji": "👍"}),
        ("DELETE", f"/comments/{c}/reactions?emoji=x", None),
        ("GET", f"/attachments/{f}", None),
        ("POST", "/attachments", {"ticketId": t, "name": "x", "sizeBytes": 1, "dataUrl": FILE}),
        ("DELETE", f"/attachments/{f}", None),
        ("GET", f"/project-attachments/{d}", None),
        (
            "POST",
            "/project-attachments",
            {"projectId": p, "title": "x", "fileName": "x", "sizeBytes": 1, "dataUrl": FILE},
        ),
        ("DELETE", f"/project-attachments/{d}", None),
    ]
    for method, path, body in attempts:
        res = ben.api(method, path, body)
        assert res.status_code == 404, f"{method} {path} -> {res.status_code} {res.text}"
    assert ana.ok("GET", f"/tickets/{t}")["title"] == "T"


def test_members_are_equal(ana, ben, anas):
    p, t = anas["project"]["id"], anas["ticket"]["id"]
    ana.ok("POST", f"/projects/{p}/members", {"userId": ben.user_id})
    ben.ok("PATCH", f"/tickets/{t}", {"title": "Renamed", "assignedToIds": [ana.user_id, ben.user_id]})
    ben.ok("POST", "/stages", {"projectId": p, "name": "QA"})
    ben.ok("DELETE", f"/tickets/{t}")
    ben.ok("DELETE", f"/projects/{p}")
    assert ana.ok("GET", "/projects") == []


def test_only_the_author_edits_a_comment(ana, ben, anas):
    ana.ok("POST", f"/projects/{anas['project']['id']}/members", {"userId": ben.user_id})
    assert ben.api("PATCH", f"/comments/{anas['comment']['id']}", {"text": "x"}).status_code == 403


def test_tickets_cannot_point_into_other_projects(ana, ben, anas):
    project, stage = make_project(ben, "BEN")
    mine = make_ticket(ben, project, stage)
    theirs = anas["ticket"]["id"]
    for patch in (
        {"linkedTicketIds": [theirs]},
        {"parentId": theirs},
        {"epicId": theirs},
        {"storyId": theirs},
        {"stageId": anas["stage"]["id"]},
        {"assignedToIds": [ana.user_id]},
        {"reportToId": ana.user_id},
    ):
        assert ben.api("PATCH", f"/tickets/{mine['id']}", patch).status_code == 422, patch
        body = {"projectId": project["id"], "stageId": stage["id"], "type": "task", "title": "x"} | patch
        assert ben.api("POST", "/tickets", body).status_code == 422, patch
    seed = f"/stages?projectId={project['id']}&ownerTicketId={theirs}&seedForTicket=true"
    assert ben.api("GET", seed).status_code == 422
    stage_body = {"projectId": project["id"], "name": "x", "ownerTicketId": theirs}
    assert ben.api("POST", "/stages", stage_body).status_code == 422


def test_deleting_an_epic_keeps_its_stories(ana, anas):
    epic = make_ticket(ana, anas["project"], anas["stage"], type="epic")
    story = make_ticket(ana, anas["project"], anas["stage"], type="story", epicId=epic["id"])
    ana.ok("DELETE", f"/tickets/{epic['id']}")
    assert ana.ok("GET", f"/tickets/{story['id']}")["epicId"] is None


def test_project_keys_are_restricted(ana):
    for key in ("A", "WE B", "A/B", "1AB", "TOOLONGKEY1"):
        assert ana.api("POST", "/projects", {"name": "Name", "key": key}).status_code == 422, key


def test_uploads_must_be_data_urls(ana, anas):
    body = {"ticketId": anas["ticket"]["id"], "name": "x", "sizeBytes": 1, "dataUrl": "javascript:alert(1)"}
    assert ana.api("POST", "/attachments", body).status_code == 422


def test_oversized_bodies_are_refused_even_without_a_length(anon):
    def chunks():
        for _ in range(MAX_REQUEST_BYTES // 65536 + 2):
            yield b"x" * 65536

    res = anon.post("/api/v1/auth/login", content=chunks(), headers={"Content-Type": "application/json"})
    assert res.status_code in (400, 413)
    assert anon.post("/api/v1/auth/login", content=b"x" * (MAX_REQUEST_BYTES + 1)).status_code == 413


# --- GitHub ---


def fake_github(monkeypatch):
    commits = [
        {"sha": "a" * 40, "commit": {"message": "web-1: start", "author": {"date": "2026-01-01"}}},
        {"sha": "b" * 40, "commit": {"message": "fix (WEB-1, WEB-2)", "author": {"date": "2026-01-02"}}},
        {"sha": "c" * 40, "commit": {"message": "WEB-11 and XWEB-1 are others", "author": {}}},
    ]
    used_tokens = []

    def get(self, path, params=None):
        used_tokens.append(self._token)
        if path == "/user":
            return {"login": "ana-gh"}
        if path == "/user/repos":
            return [{"full_name": "ana/site"}]
        if path.endswith("/branches"):
            return [{"commit": {"sha": "f" * 40}}]
        if path.endswith("/commits") and path.startswith("/repos"):
            return commits
        if path == "/search/commits":
            return {"items": commits[:1]}
        if path.endswith("/pulls"):
            return [{"number": 7, "title": "PR", "html_url": "https://github.com/ana/site/pull/7"}]
        return {"full_name": "ana/site"}

    monkeypatch.setattr(GitHubClient, "_get", get)
    return used_tokens


TOKEN = "github_pat_" + "x" * 40


def test_github_tracking_uses_the_linkers_token(ana, ben, anas, monkeypatch):
    used = fake_github(monkeypatch)
    p, t = anas["project"]["id"], anas["ticket"]["id"]
    assert ana.api("PUT", f"/projects/{p}/github", {"repo": "ana/site"}).status_code == 409
    saved = ana.ok("PUT", "/auth/github-token", {"token": TOKEN})
    assert saved["githubLogin"] == "ana-gh"
    assert ana.ok("PUT", f"/projects/{p}/github", {"repo": "ana/site"})["githubRepo"] == "ana/site"

    ana.ok("POST", f"/projects/{p}/members", {"userId": ben.user_id})
    # Ben reads the linked repository's activity, but can't list Ana's others.
    assert ben.ok("GET", f"/projects/{p}/github/pulls")[0]["number"] == 7
    assert [c["shortSha"] for c in ben.ok("GET", f"/tickets/{t}/github/commits")] == ["b" * 7, "a" * 7]
    assert set(used) == {TOKEN}
    assert ben.api("GET", "/github/repos").status_code == 409
    for path in ("/users", "/auth/account", "/projects"):
        assert TOKEN not in ana.api("GET", path).text


def test_github_repo_name_cannot_escape_the_api_path(ana, anas, monkeypatch):
    fake_github(monkeypatch)
    ana.ok("PUT", "/auth/github-token", {"token": TOKEN})
    for repo in ("ana", "ana/..", "ana/.", "../user", "ana/site/../../x", "ana/site?x=1", "ana/site#x"):
        res = ana.api("PUT", f"/projects/{anas['project']['id']}/github", {"repo": repo})
        assert res.status_code == 422, repo
