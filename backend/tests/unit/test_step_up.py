# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""PG-203 step-up: the checks that make the confirmation real rather than a
dialog. Each test here maps to a way the feature could look like it works while
authorising something it should not."""
from datetime import timedelta
from unittest import mock

import pytest
from django.utils import timezone

from payglue_backend.authn import step_up
from payglue_backend.authn.step_up import (
    StepUpError,
    issue_challenge,
    require_step_up,
    verify_challenge,
)
from payglue_backend.tenants.models import StepUpChallenge, StepUpGrant, UserProfile

pytestmark = pytest.mark.django_db

DELETE = StepUpChallenge.Purpose.DELETE_ACCOUNT
TRANSFER = StepUpChallenge.Purpose.OWNER_TRANSFER


def _profile(suffix: str = "a") -> UserProfile:
    return UserProfile.objects.create(
        firebase_uid=f"uid-step-up-{suffix}", email=f"step-up-{suffix}@example.com"
    )


class _Request:
    """Minimal stand-in: require_step_up only ever reads a header."""

    def __init__(self, token: str | None = None) -> None:
        self.headers = {step_up.STEP_UP_HEADER: token} if token else {}


def _issue_email_challenge(profile: UserProfile, purpose: str) -> str:
    """Issue an email challenge and return the plaintext code.

    The send itself is patched out because we are testing the gate, not the
    mail.
    """
    sent: dict[str, str] = {}

    def _capture(prof, code, purp):
        sent["code"] = code

    with mock.patch.object(step_up, "_send_code_email", _capture):
        issued = issue_challenge(profile, purpose)
    assert issued.method == StepUpChallenge.Method.EMAIL
    return sent["code"]


def test_correct_code_issues_a_grant() -> None:
    profile = _profile()
    code = _issue_email_challenge(profile, DELETE)

    token = verify_challenge(profile, DELETE, code)

    assert token
    assert StepUpGrant.objects.filter(user_profile=profile, purpose=DELETE).count() == 1


def test_wrong_code_is_rejected_and_burns_an_attempt() -> None:
    profile = _profile()
    _issue_email_challenge(profile, DELETE)

    with pytest.raises(StepUpError):
        verify_challenge(profile, DELETE, "000000")

    challenge = StepUpChallenge.objects.get(user_profile=profile)
    assert challenge.attempts == 1
    assert challenge.consumed_at is None  # still usable, just one guess down
    assert not StepUpGrant.objects.exists()


def test_expired_challenge_is_rejected() -> None:
    profile = _profile()
    code = _issue_email_challenge(profile, DELETE)
    StepUpChallenge.objects.filter(user_profile=profile).update(
        expires_at=timezone.now() - timedelta(seconds=1)
    )

    with pytest.raises(StepUpError):
        verify_challenge(profile, DELETE, code)
    assert not StepUpGrant.objects.exists()


def test_attempt_limit_closes_the_challenge_even_for_the_right_code() -> None:
    """Otherwise a six-digit space is walkable: guess freely, then finish."""
    profile = _profile()
    code = _issue_email_challenge(profile, DELETE)
    StepUpChallenge.objects.filter(user_profile=profile).update(
        attempts=StepUpChallenge.MAX_ATTEMPTS
    )

    with pytest.raises(StepUpError):
        verify_challenge(profile, DELETE, code)
    assert not StepUpGrant.objects.exists()


def test_reissuing_supersedes_the_previous_code() -> None:
    """Reopening the dialog must not leave an older code live."""
    profile = _profile()
    first = _issue_email_challenge(profile, DELETE)
    second = _issue_email_challenge(profile, DELETE)
    assert first != second

    with pytest.raises(StepUpError):
        verify_challenge(profile, DELETE, first)
    assert verify_challenge(profile, DELETE, second)


def test_grant_is_single_use() -> None:
    """Confirming once must authorise exactly one destructive call."""
    profile = _profile()
    token = verify_challenge(profile, DELETE, _issue_email_challenge(profile, DELETE))

    require_step_up(_Request(token), profile, DELETE)  # spends it
    with pytest.raises(StepUpError):
        require_step_up(_Request(token), profile, DELETE)


def test_grant_does_not_cross_purposes() -> None:
    """Confirming an owner transfer must never also authorise a deletion."""
    profile = _profile()
    token = verify_challenge(profile, TRANSFER, _issue_email_challenge(profile, TRANSFER))

    with pytest.raises(StepUpError):
        require_step_up(_Request(token), profile, DELETE)


def test_grant_does_not_cross_users() -> None:
    profile = _profile("a")
    other = _profile("b")
    token = verify_challenge(profile, DELETE, _issue_email_challenge(profile, DELETE))

    with pytest.raises(StepUpError):
        require_step_up(_Request(token), other, DELETE)


def test_expired_grant_is_refused() -> None:
    profile = _profile()
    token = verify_challenge(profile, DELETE, _issue_email_challenge(profile, DELETE))
    StepUpGrant.objects.filter(user_profile=profile).update(
        expires_at=timezone.now() - timedelta(seconds=1)
    )

    with pytest.raises(StepUpError):
        require_step_up(_Request(token), profile, DELETE)


def test_missing_header_is_refused() -> None:
    """The default path for anyone calling the API directly, skipping the UI."""
    with pytest.raises(StepUpError):
        require_step_up(_Request(), _profile(), DELETE)


def test_plaintext_code_is_never_stored() -> None:
    profile = _profile()
    code = _issue_email_challenge(profile, DELETE)
    challenge = StepUpChallenge.objects.get(user_profile=profile)

    assert code not in challenge.code_hash
    assert len(challenge.code_hash) == 64


def test_unknown_purpose_is_rejected() -> None:
    with pytest.raises(StepUpError):
        issue_challenge(_profile(), "something_else")


def test_a_mail_that_cannot_be_sent_is_not_blamed_on_the_user() -> None:
    with mock.patch.object(step_up, "_send_code_email", side_effect=OSError("no mail server")):
        with pytest.raises(step_up.StepUpUnavailable):
            issue_challenge(_profile(), DELETE)
