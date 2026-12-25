# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The way back in for an installation that sends no mail."""
from unittest import mock

import pytest
from django.core.management import CommandError, call_command

from payglue_backend.authn import local_identity
from payglue_backend.tenants.models import UserProfile

pytestmark = pytest.mark.django_db

GOOD = "correct-horse-staple-42"


def _run(email: str, *typed: str) -> None:
    with mock.patch("getpass.getpass", side_effect=list(typed)):
        call_command("set_account_password", email)


def test_an_account_without_a_password_gets_one() -> None:
    UserProfile.objects.create(firebase_uid="from-before", email="owner@example.com")

    _run("Owner@example.com", GOOD, GOOD)

    assert local_identity.authenticate("owner@example.com", GOOD) is not None


@pytest.mark.parametrize(
    ("email", "typed"),
    [
        ("nobody@example.com", ()),
        ("owner@example.com", (GOOD, "something-else-9")),
        ("owner@example.com", ("12345678", "12345678")),
    ],
)
def test_nothing_changes_when_something_is_wrong(email: str, typed: tuple[str, ...]) -> None:
    profile = UserProfile.objects.create(firebase_uid="from-before", email="owner@example.com")
    before = profile.password

    with pytest.raises(CommandError):
        _run(email, *typed)

    profile.refresh_from_db()
    assert profile.password == before
