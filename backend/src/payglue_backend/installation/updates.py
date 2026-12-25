# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""Which versions of PayGlue-OS exist, read from the public releases on GitHub.

The request carries nothing about this installation. It is made at most once a
day, when somebody opens the dashboard, and not at all once it is switched off.
Nothing is ever installed from here.
"""
import json
import logging
import re
from datetime import timedelta
from urllib import request

from django.conf import settings
from django.utils import timezone

from payglue_backend import __version__
from payglue_backend.installation.models import Installation

logger = logging.getLogger(__name__)

FEED_URL = "https://api.github.com/repos/PayGlue/PayGlue-OS/releases?per_page=100"
CHECK_EVERY = timedelta(days=1)
TIMEOUT_SECONDS = 8
MAX_NOTES_CHARS = 20_000

# A release is a security fix when its title says so, or when its notes have a
# section "Security fix". A dependency update that merely mentions an advisory
# in passing is not one.
_SECURITY_TITLE = re.compile(r"\bsecurity\b", re.IGNORECASE)
_SECURITY_SECTION = re.compile(r"^#+\s*security fix(es)?\s*$", re.IGNORECASE | re.MULTILINE)
_VERSION = re.compile(r"^v?(\d+)\.(\d+)\.(\d+)$")


def _parts(version: str) -> tuple[int, int, int] | None:
    match = _VERSION.match(version)
    return (int(match[1]), int(match[2]), int(match[3])) if match else None


def check_due(installation: Installation) -> bool:
    asked = installation.releases_checked_at
    return installation.update_check_enabled and (
        asked is None or timezone.now() - asked >= CHECK_EVERY
    )


def check(installation: Installation) -> bool:
    """Read the releases. False when that did not work, the old list stays then."""
    req = request.Request(
        settings.UPDATE_FEED_URL or FEED_URL,
        headers={"Accept": "application/vnd.github+json", "User-Agent": "PayGlue-OS"},
    )
    worked = False
    try:
        with request.urlopen(req, timeout=TIMEOUT_SECONDS) as response:
            feed = json.load(response)
        installation.releases = [
            {
                "version": str(entry["tag_name"]),
                "title": str(entry.get("name") or entry["tag_name"]),
                "notes": str(entry.get("body") or "")[:MAX_NOTES_CHARS],
                "url": str(entry.get("html_url") or ""),
                "published_at": entry.get("published_at"),
            }
            for entry in feed
            if not entry.get("draft")
            and not entry.get("prerelease")
            and _parts(str(entry["tag_name"]))
        ]
        worked = True
    except Exception as exc:  # noqa: BLE001 - a missed check must never matter
        logger.info("updates: the releases could not be read: %s", type(exc).__name__)
    # Also after a failure, so a server without internet access does not wait
    # for the timeout every time somebody opens the dashboard.
    installation.releases_checked_at = timezone.now()
    installation.save(update_fields=["releases", "releases_checked_at", "updated_at"])
    return worked


def _is_security(entry: dict[str, object]) -> bool:
    return bool(
        _SECURITY_TITLE.search(str(entry["title"])) or _SECURITY_SECTION.search(str(entry["notes"]))
    )


def _sorted(installation: Installation) -> list[tuple[tuple[int, int, int], dict[str, object]]]:
    """The known releases, newest first."""
    known = [(_parts(str(entry["version"])), entry) for entry in installation.releases]
    return sorted(
        ((parts, entry) for parts, entry in known if parts), key=lambda pair: pair[0], reverse=True
    )


def history(installation: Installation) -> list[dict[str, object]]:
    """The releases worth showing, everything else is on GitHub.

    That is the newest one, the running one, and in between and before them the
    major versions and the security fixes, back to the last major version
    before the running one.
    """
    running = _parts(__version__) or (0, 0, 0)
    shown = []
    for parts, entry in _sorted(installation):
        major = parts[1:] == (0, 0)
        security = _is_security(entry)
        if major or security or parts == running or (not shown and parts > running):
            shown.append({**entry, "major": major, "security": security})
        if major and parts < running:
            break
    return shown


def available_update(installation: Installation) -> dict[str, object] | None:
    """The newest released version, if it is newer than the one running, and
    whether anything up to it fixes a security problem."""
    running = _parts(__version__) or (0, 0, 0)
    newer = [entry for parts, entry in _sorted(installation) if parts > running]
    if not newer:
        return None
    return {"version": newer[0]["version"], "security": any(_is_security(e) for e in newer)}
