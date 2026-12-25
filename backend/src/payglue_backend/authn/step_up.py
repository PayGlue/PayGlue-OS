# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""Confirming destructive actions with a code by email.

The user stays signed in and confirms once, in an overlay. A code goes to the
address of the account, and entering it hands back a single-use grant that the
destructive endpoint spends. The check is on the server: an overlay the client
could skip by calling the API directly would not be a control.
"""
import hashlib
import logging
import secrets
from dataclasses import dataclass
from datetime import timedelta

from django.utils import timezone

from payglue_backend.tenants.models import (
    StepUpChallenge,
    StepUpGrant,
    UserProfile,
    _generate_step_up_code,
    _hash_step_up_secret,
)

logger = logging.getLogger(__name__)

STEP_UP_HEADER = "X-Step-Up-Token"


class StepUpError(Exception):
    """Anything that should surface to the client as a 4xx with a safe message."""


class StepUpUnavailable(Exception):
    """The code could not be mailed. Distinct from StepUpError so the view can
    answer 503 rather than blaming the user's code."""


@dataclass(frozen=True)
class ChallengeIssued:
    method: str


def _send_code_email(profile: UserProfile, code: str, purpose: str) -> None:
    """Mail the code.

    Sent through `_send_branded` rather than the admin-editable
    `_send_templated` path used by lifecycle mail, on purpose. Those templates
    carry an `enabled` switch and swallow send failures; either behaviour here
    would lock a user out of confirming anything, with no clue why.
    """
    from payglue_backend.authn.lifecycle_emails import _send_branded

    action = dict(StepUpChallenge.Purpose.choices).get(purpose, purpose)
    _send_branded(
        f"Your PayGlue confirmation code: {code}",
        (
            f"Someone asked to confirm this action on your account: {action}.\n\n"
            f"Your confirmation code is {code}. It expires in 10 minutes.\n\n"
            "If this was not you, do not enter the code. Your account is unchanged, "
            "but you should change your password in Preferences.\n\n"
            "__\nCheers,\nPayGlue - Team"
        ),
        [profile.email],
    )


def issue_challenge(profile: UserProfile, purpose: str) -> ChallengeIssued:
    """Start a confirmation by mailing a code."""
    if purpose not in StepUpChallenge.Purpose.values:
        raise StepUpError("Unknown confirmation purpose.")

    # Supersede anything still pending for the same purpose, so a user who
    # reopens the dialog is not racing an older code against a newer one.
    StepUpChallenge.objects.filter(
        user_profile=profile, purpose=purpose, consumed_at__isnull=True
    ).update(consumed_at=timezone.now())

    expires_at = timezone.now() + timedelta(seconds=StepUpChallenge.TTL_SECONDS)

    code = _generate_step_up_code()
    StepUpChallenge.objects.create(
        user_profile=profile,
        purpose=purpose,
        method=StepUpChallenge.Method.EMAIL,
        code_hash=_hash_step_up_secret(code),
        expires_at=expires_at,
    )
    try:
        _send_code_email(profile, code, purpose)
    except Exception as exc:
        logger.exception("Confirmation code could not be sent")
        raise StepUpUnavailable(
            "The confirmation code could not be sent. Check the mail settings of this installation."
        ) from exc
    return ChallengeIssued(method=StepUpChallenge.Method.EMAIL)


def verify_challenge(profile: UserProfile, purpose: str, code: str) -> str:
    """Check the code and hand back a single-use grant token."""
    challenge = (
        StepUpChallenge.objects.filter(
            user_profile=profile, purpose=purpose, consumed_at__isnull=True
        )
        .order_by("-created_at")
        .first()
    )
    if challenge is None:
        raise StepUpError("Start the confirmation again.")
    if challenge.expires_at <= timezone.now():
        challenge.consumed_at = timezone.now()
        challenge.save(update_fields=["consumed_at"])
        raise StepUpError("That code expired. Start the confirmation again.")
    if challenge.attempts >= StepUpChallenge.MAX_ATTEMPTS:
        challenge.consumed_at = timezone.now()
        challenge.save(update_fields=["consumed_at"])
        raise StepUpError("Too many attempts. Start the confirmation again.")

    # Count the attempt before checking it, so a crash mid-verify cannot hand
    # out a free guess.
    challenge.attempts += 1
    challenge.save(update_fields=["attempts"])

    code = (code or "").strip()
    # compare_digest so a wrong code cannot be narrowed down by timing.
    if not secrets.compare_digest(challenge.code_hash, _hash_step_up_secret(code)):
        raise StepUpError("That code was not accepted.")

    challenge.consumed_at = timezone.now()
    challenge.save(update_fields=["consumed_at"])

    token = secrets.token_urlsafe(32)
    StepUpGrant.objects.create(
        user_profile=profile,
        purpose=purpose,
        token_hash=hashlib.sha256(token.encode("utf-8")).hexdigest(),
        expires_at=timezone.now() + timedelta(seconds=StepUpGrant.TTL_SECONDS),
    )
    return token


def require_step_up(request: object, profile: UserProfile, purpose: str) -> None:
    """Spend a grant, or refuse the action.

    Every destructive endpoint calls this. The grant is single use: confirming
    an owner transfer must not silently also authorise deleting the account.
    """
    token = request.headers.get(STEP_UP_HEADER, "").strip()
    if not token:
        raise StepUpError("This action needs to be confirmed.")

    grant = StepUpGrant.objects.filter(
        token_hash=hashlib.sha256(token.encode("utf-8")).hexdigest(),
        user_profile=profile,
        purpose=purpose,
        consumed_at__isnull=True,
    ).first()
    if grant is None:
        raise StepUpError("This action needs to be confirmed.")
    if grant.expires_at <= timezone.now():
        raise StepUpError("That confirmation expired. Please confirm again.")

    grant.consumed_at = timezone.now()
    grant.save(update_fields=["consumed_at"])
