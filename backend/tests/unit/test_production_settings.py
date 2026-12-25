# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""Outside of development, keys everybody knows keep the backend from starting."""
import os
import subprocess
import sys

import pytest

PUBLIC_KEY = "bWFzdGVya2V5Zm9ybG9jYWxkZXZlbG9wbWVudG9ubHk="
OWN_KEY = "Ax6a1qI2W3nF8y9pR0cVb5tHj7kLmN2oQdSeUfXgYzA="


def _start(**env: str) -> subprocess.CompletedProcess[str]:
    base = {k: v for k, v in os.environ.items() if not k.startswith(("DJANGO_", "CREDENTIAL_"))}
    return subprocess.run(
        [sys.executable, "-c", "import payglue_backend.config.settings as s; print(getattr(s, 'SECURE_HSTS_SECONDS', 0), hasattr(s, 'SECURE_HSTS_INCLUDE_SUBDOMAINS'))"],
        env={**base, "PYTHONPATH": os.pathsep.join(sys.path), **env},
        capture_output=True,
        text=True,
        timeout=60,
    )


@pytest.mark.parametrize(
    ("env", "named"),
    [
        ({"CREDENTIAL_ENCRYPTION_KEY": OWN_KEY}, "DJANGO_SECRET_KEY"),
        ({"DJANGO_SECRET_KEY": "change-me-use-openssl-rand-base64-48", "CREDENTIAL_ENCRYPTION_KEY": OWN_KEY}, "DJANGO_SECRET_KEY"),
        ({"DJANGO_SECRET_KEY": "own", "CREDENTIAL_ENCRYPTION_KEY": PUBLIC_KEY}, "CREDENTIAL_ENCRYPTION_KEY"),
    ],
)
def test_a_public_key_stops_the_start(env, named):
    result = _start(**env)
    assert result.returncode != 0
    assert named in result.stderr


def test_the_old_public_key_may_still_be_read_with():
    result = _start(DJANGO_SECRET_KEY="own", CREDENTIAL_ENCRYPTION_KEY=OWN_KEY, CREDENTIAL_ENCRYPTION_KEY_PREVIOUS=PUBLIC_KEY)
    assert result.returncode == 0, result.stderr
    # HSTS for this host only, not for whatever else runs below the domain.
    assert result.stdout.split() == ["31536000", "False"]


def test_development_still_starts_with_the_defaults():
    assert _start(DJANGO_DEBUG="1", CREDENTIAL_ENCRYPTION_KEY=PUBLIC_KEY).returncode == 0
