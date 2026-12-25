# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""Databases and Redis in the compose files are open on the own machine only.

They run with a well known password or none at all.
"""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]


@pytest.mark.parametrize("name", ["docker-compose.yml", "backend/docker-compose.yml"])
def test_database_ports_are_bound_to_this_machine(name):
    published = re.findall(r'^\s+- "([^"]+:(?:5432|6379|3306))"$', (ROOT / name).read_text(), re.MULTILINE)
    assert published
    assert [p for p in published if not p.startswith("127.0.0.1:")] == []
