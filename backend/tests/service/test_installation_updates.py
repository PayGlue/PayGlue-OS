# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The update check reads a public list and never gets in the way."""
import io
import json
from datetime import timedelta

import pytest
from django.core.cache import cache
from django.test import Client
from django.utils import timezone

from payglue_backend.installation import updates
from payglue_backend.installation.models import Installation
from payglue_backend.tenants.models import UserProfile

pytestmark = pytest.mark.django_db


def _entry(version: str, **more) -> dict:
    return {"tag_name": version, "name": f"PayGlue-OS {version}", "body": "- a change",
            "html_url": f"https://github.com/x/{version}", "published_at": "2027-01-01T10:00:00Z",
            "draft": False, "prerelease": False, **more}


@pytest.fixture
def feed(monkeypatch):
    cache.clear()
    seen = {"requests": [], "entries": [_entry("v2.0.0"), _entry("v1.0.0")], "fail": False}

    def _open(req, timeout):
        seen["requests"].append(req)
        if seen["fail"]:
            raise OSError("no internet")
        return io.BytesIO(json.dumps(seen["entries"]).encode())

    monkeypatch.setattr(updates.request, "urlopen", _open)
    monkeypatch.setattr(updates, "__version__", "2.0.0")
    return seen


@pytest.fixture
def admin(monkeypatch) -> dict[str, str]:
    profile = UserProfile.objects.create(
        firebase_uid="first", email="first@example.com", is_first_account=True
    )

    class _Verifier:
        def verify(self, token: str):
            del token
            return profile

    monkeypatch.setattr(
        "payglue_backend.authn.authentication.get_auth_token_verifier", lambda: _Verifier()
    )
    return {"HTTP_AUTHORIZATION": "Bearer stub.header.signature"}


def _releases(admin: dict) -> dict:
    return Client().get("/api/v1/installation/releases", **admin).json()


def test_it_asks_once_a_day(feed, admin) -> None:
    first = _releases(admin)
    _releases(admin)
    assert [entry["version"] for entry in first["releases"]] == ["v2.0.0", "v1.0.0"]
    assert len(feed["requests"]) == 1

    Installation.objects.update(releases_checked_at=timezone.now() - timedelta(days=1, minutes=1))
    _releases(admin)
    assert len(feed["requests"]) == 2


def test_the_request_says_nothing_about_the_installation(feed, admin) -> None:
    _releases(admin)
    sent = feed["requests"][0]
    assert sent.get_method() == "GET"
    assert sent.data is None
    assert {k.lower(): v for k, v in sent.header_items()} == {
        "accept": "application/vnd.github+json", "user-agent": "PayGlue-OS",
    }


@pytest.mark.parametrize(
    ("newest", "expected"),
    [("v1.0.9", None), ("v2.0.0", None), ("v2.0.1", "v2.0.1"), ("v2.0.10", "v2.0.10"),
     ("v10.0.0", "v10.0.0")],
)
def test_only_a_newer_version_is_an_update(feed, admin, newest, expected) -> None:
    feed["entries"] = [_entry("v1.0.2"), _entry(newest), _entry("v2.0.0")]
    available = _releases(admin)["installation"]["updates"]["available"]
    assert available == (expected and {"version": expected, "security": False})


def test_drafts_and_previews_are_left_out(feed, admin) -> None:
    feed["entries"] = [_entry("v3.0.0", draft=True), _entry("v3.0.1", prerelease=True),
                       _entry("v3.0.0-beta.1"), _entry("v2.0.0")]
    answer = _releases(admin)
    assert [entry["version"] for entry in answer["releases"]] == ["v2.0.0"]
    assert answer["installation"]["updates"]["available"] is None


def test_switched_off_it_asks_only_by_hand(feed, admin) -> None:
    off = Client().patch(
        "/api/v1/installation", {"update_check": False}, content_type="application/json", **admin
    ).json()
    assert off["updates"]["enabled"] is False
    assert off["updates"]["due"] is False
    _releases(admin)
    assert feed["requests"] == []

    by_hand = Client().post("/api/v1/installation/releases", **admin).json()
    assert by_hand["worked"] is True
    assert len(feed["requests"]) == 1


def test_without_internet_the_known_list_stays(feed, admin) -> None:
    _releases(admin)
    feed["fail"] = True
    answer = Client().post("/api/v1/installation/releases", **admin).json()
    assert answer["worked"] is False
    assert [entry["version"] for entry in answer["releases"]] == ["v2.0.0", "v1.0.0"]


def test_opening_the_dashboard_does_not_wait_for_github(feed, admin) -> None:
    state = Client().get("/api/v1/installation", **admin).json()
    assert state["updates"]["due"] is True
    assert feed["requests"] == []


def test_the_history_keeps_to_major_versions_and_security_fixes(feed, admin) -> None:
    feed["entries"] = [
        _entry("v2.2.0"), _entry("v2.1.1", name="PayGlue-OS v2.1.1: security fix"), _entry("v2.1.0"),
        _entry("v2.0.0"), _entry("v1.0.9"),
        _entry("v1.0.8", body="Intro.\n\n## Security fix\n\n- **One**"),
        _entry("v1.0.3", name="v1.0.3: dependency updates", body="## Security\n\n- a library"),
        _entry("v1.0.0"), _entry("v0.12.1", name="v0.12.1: security update"),
    ]
    answer = _releases(admin)
    assert [(e["version"], e["major"], e["security"]) for e in answer["releases"]] == [
        ("v2.2.0", False, False), ("v2.1.1", False, True), ("v2.0.0", True, False),
        ("v1.0.8", False, True), ("v1.0.0", True, False),
    ]
    assert answer["installation"]["updates"]["available"] == {"version": "v2.2.0", "security": True}


def test_an_old_security_fix_is_no_reason_to_warn(feed, admin) -> None:
    feed["entries"] = [_entry("v2.0.1"), _entry("v1.0.6", name="v1.0.6: security fix"), _entry("v1.0.0")]
    assert _releases(admin)["installation"]["updates"]["available"]["security"] is False
