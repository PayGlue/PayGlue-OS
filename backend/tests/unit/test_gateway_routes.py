# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The web server in front has to pass on every path the backend answers.

One it does not know gets the dashboard instead, with status 200. A payment
provider takes that for a delivered webhook and never sends it again.
"""
import re
from pathlib import Path

import pytest
from django.urls import get_resolver

ROOT = Path(__file__).resolve().parents[3]


def _caddy_pattern() -> re.Pattern[str]:
    caddyfile = (ROOT / "frontend" / "Caddyfile").read_text()
    return re.compile(re.search(r"@backend path_regexp (\S+)", caddyfile).group(1))


def _dev_patterns() -> list[re.Pattern[str]]:
    config = (ROOT / "frontend" / "vite.config.ts").read_text()
    found = re.findall(r"^\s+'(\^/.+)': \{", config, re.MULTILINE)
    return [re.compile(p.replace("\\\\", "\\")) for p in found]


def _example(route: str) -> str:
    # Groups can hold groups, so the innermost go first.
    path = route
    while re.search(r"\((?!\?P)[^()]*\)\??", path):
        path = re.sub(r"\((?!\?P)[^()]*\)\??", "", path)
    path = re.sub(r"\(\?P<tenant_slug>[^()]*\)", "my-blog", path)
    path = re.sub(r"\(\?P<\w+>[^()]*\)", "x1", path)
    path = re.sub(r"<(?:\w+:)?\w+>", "1", path)
    return "/" + path.replace("^", "").replace("$", "").replace("\\Z", "").replace("/?", "/").replace("\\", "")


ROUTES = [_example(str(p.pattern)) for p in get_resolver().url_patterns]


def test_the_routes_were_read():
    assert len(ROUTES) > 40
    assert not [r for r in ROUTES if re.search(r"[()<>*+?\[]", r)]


@pytest.mark.parametrize("path", ROUTES)
def test_every_backend_route_reaches_the_backend(path):
    assert _caddy_pattern().search(path), f"{path} would get the dashboard"
    assert any(p.search(path) for p in _dev_patterns()), f"{path} is missing in vite.config.ts"


@pytest.mark.parametrize(
    "path", ["/", "/login", "/plans", "/t/my-blog/connections", "/t/my-blog/analytics", "/setup", "/assets/index-abc.js"]
)
def test_pages_of_the_dashboard_do_not(path):
    assert not _caddy_pattern().search(path)
    assert not any(p.search(path) for p in _dev_patterns())
