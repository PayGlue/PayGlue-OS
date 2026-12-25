# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The email that identifies an account comes from the identity provider's own
claim, never from metadata the user can edit."""
import time

import pytest

from payglue_backend.authn.verifier import InvalidAuthTokenError, _extract_claims


def _payload(**extra) -> dict:
    return {"sub": "uid-1", "exp": time.time() + 60, **extra}


def test_top_level_email_is_used() -> None:
    claims = _extract_claims(
        _payload(email="me@example.com", user_metadata={"email": "victim@example.com"})
    )
    assert claims.email == "me@example.com"


@pytest.mark.parametrize("email", [None, ""])
def test_user_editable_email_is_not_accepted(email) -> None:
    with pytest.raises(InvalidAuthTokenError):
        _extract_claims(_payload(email=email, user_metadata={"email": "victim@example.com"}))
