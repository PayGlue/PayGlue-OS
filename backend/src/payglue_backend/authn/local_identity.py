# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The accounts of this installation.

They live in this database: Django hashes the passwords, Django's token
generator carries the reset and invitation links, and this module signs the
bearer tokens the API expects.

What this deliberately does not do:

* No authenticator codes. Destructive actions ask for a code by email.
* No server-side session to log out of. Tokens are short-lived and the client
  drops them. What a logout must actually guarantee, that a stolen token stops
  working once the password changes, is covered: the token carries a fingerprint
  of the password hash and verification checks it against the row.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import secrets
import time
import uuid

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.db import transaction
from django.utils import timezone

from payglue_backend.authn.invitations import normalize_email
from payglue_backend.core.public_urls import app_base
from payglue_backend.tenants.models import Tenant, UserProfile

logger = logging.getLogger(__name__)

# Marks a token as ours. Without it a token minted by another application that
# happens to share a secret would sail straight through.
ISSUER = "payglue-local"

# Every locally created identity gets this prefix in firebase_uid, so the
# origin of an account is readable in the database without a join.
UID_PREFIX = "local:"


class LocalAuthError(Exception):
    """Credentials were wrong, or the account cannot sign in this way."""


class InviteError(Exception):
    """The invitation did not go out, so no account was created."""


def _signing_key() -> bytes:
    """LOCAL_AUTH_JWT_SECRET when set, otherwise the Django secret key.

    Falling back means one less thing to configure for someone who just wants
    to start the thing, and rotating SECRET_KEY invalidating every token is the
    behaviour you would want anyway. A separate value stays available for
    installations that rotate the two on different schedules.
    """
    secret = getattr(settings, "LOCAL_AUTH_JWT_SECRET", "") or settings.SECRET_KEY
    return secret.encode("utf-8")


def _token_ttl_seconds() -> int:
    return int(getattr(settings, "LOCAL_AUTH_TOKEN_TTL_HOURS", 12)) * 3600


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def password_fingerprint(password_hash: str) -> str:
    """A short, non-reversible stand-in for the current password.

    Put in the token and compared on every request. Changing the password
    changes the hash, which changes this, which retires every token issued
    before the change. The hash itself never leaves the database.
    """
    return hashlib.sha256(password_hash.encode("utf-8")).hexdigest()[:16]


def issue_token(profile: UserProfile) -> tuple[str, int]:
    """Returns (token, unix expiry) for an account that has just proven itself."""
    now = int(time.time())
    expires_at = now + _token_ttl_seconds()
    payload = {
        "iss": ISSUER,
        "sub": profile.firebase_uid,
        "email": profile.email,
        "iat": now,
        "exp": expires_at,
        "pwd": password_fingerprint(profile.password),
    }
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    body = _b64(json.dumps(payload, separators=(",", ":")).encode())
    signing_input = f"{header}.{body}".encode("ascii")
    signature = _b64(hmac.new(_signing_key(), signing_input, hashlib.sha256).digest())
    return f"{header}.{body}.{signature}", expires_at


def authenticate(email: str, password: str) -> UserProfile:
    """The one place a password is checked. Raises LocalAuthError otherwise.

    Runs the hasher even when no account matches, so the response time does not
    tell an attacker which addresses exist here.
    """
    normalized = normalize_email(email)
    profile = UserProfile.objects.filter(email=normalized).first()
    stored = profile.password if profile is not None else ""
    if not stored:
        # A real hash so the comparison costs what a real one costs.
        make_password(password)
        raise LocalAuthError("Email or password is incorrect.")

    if not check_password(password, stored):
        raise LocalAuthError("Email or password is incorrect.")

    profile.last_login = timezone.now()
    profile.save(update_fields=["last_login", "updated_at"])
    return profile


def set_password(profile: UserProfile, raw_password: str) -> None:
    profile.password = make_password(raw_password)
    profile.save(update_fields=["password", "updated_at"])


def has_local_password(profile: UserProfile) -> bool:
    return bool(profile.password)


def installation_has_users() -> bool:
    return UserProfile.objects.exists()


def setup_is_finished() -> bool:
    """Whether the setup has nothing left to ask. A publication settles it too:
    whoever has one is past the setup, however they got there."""
    from payglue_backend.installation.models import Installation

    return (
        Installation.objects.filter(setup_finished_at__isnull=False).exists()
        or Tenant.objects.exists()
    )


def create_user(email: str, password: str, *, first_account: bool = False) -> UserProfile:
    """Creates a local account. Does NOT decide whether one may be created.

    The gate lives in the callers: bootstrap_first_user() for the very first
    account, invite_user() for every one after it.
    """
    normalized = normalize_email(email)
    profile = UserProfile.objects.create(
        firebase_uid=f"{UID_PREFIX}{uuid.uuid4().hex}",
        email=normalized,
        password=make_password(password),
        is_first_account=first_account,
    )
    return profile


def bootstrap_first_user(
    email: str, password: str, place: dict[str, str] | None = None
) -> UserProfile:
    """Creates the first account on an installation that has none.

    The check is the whole security of the setup wizard, which is why it is
    here and not in the interface. An installation that is reachable from the
    internet and has an open registration endpoint is the easiest way there is
    to lose it, so the second caller of this gets nothing: once a single
    UserProfile exists, this raises, permanently. `place` is the first step of
    the setup and is written in the same transaction.
    """
    with transaction.atomic():
        # The read is only the fast path, and on its own it is a race: two
        # requests arriving together both find the table empty and both go on
        # to insert. What settles it is the unique index behind
        # is_first_account, which lets exactly one of them commit and hands the
        # other an IntegrityError. The caller turns that into the same answer a
        # latecomer gets.
        if installation_has_users():
            raise LocalAuthError("This installation already has an account.")
        profile = create_user(email, password, first_account=True)
        if place:
            from payglue_backend.installation.models import Installation

            row = Installation.load()
            row.mode, row.address = place["mode"], place["address"]
            row.save(update_fields=["mode", "address", "updated_at"])
        return profile


class _ProfileTokenGenerator(PasswordResetTokenGenerator):
    """Django's generator, pointed at UserProfile.

    It only ever reads pk, password, last_login and email off the object, all
    of which this model has. Folding the password hash in is what makes a reset
    link stop working the moment it has been used.
    """

    def _make_hash_value(self, user: UserProfile, timestamp: int) -> str:
        login_timestamp = "" if user.last_login is None else user.last_login.replace(
            microsecond=0, tzinfo=None
        )
        return f"{user.pk}{user.password}{login_timestamp}{timestamp}{user.email}"


_token_generator = _ProfileTokenGenerator()


def make_reset_token(profile: UserProfile) -> str:
    return _token_generator.make_token(profile)


def check_reset_token(profile: UserProfile, token: str) -> bool:
    return _token_generator.check_token(profile, token)


def reset_identifier(profile: UserProfile) -> str:
    """The part of a reset link that names the account.

    This is the primary key, base64 of it and nothing more, so treat it as
    guessable. It carries no security: the token beside it does, and that one
    is an HMAC over the secret key, the stored password hash and the last sign
    in. Knowing which account a link is for buys an attacker nothing without
    it.
    """
    return base64.urlsafe_b64encode(str(profile.pk).encode()).decode().rstrip("=")


def profile_from_reset_identifier(identifier: str) -> UserProfile | None:
    try:
        padding = "=" * (-len(identifier) % 4)
        pk = int(base64.urlsafe_b64decode(identifier + padding).decode())
    except Exception:
        return None
    return UserProfile.objects.filter(pk=pk).first()


def password_link(profile: UserProfile) -> str:
    """The address where this account sets a new password, or "" while the
    installation does not know its own address."""
    base_url = app_base()
    if not base_url:
        return ""
    return f"{base_url}/auth/reset?id={reset_identifier(profile)}&token={make_reset_token(profile)}"


def invite_user(email: str, *, invited_by: str, tenant_slug: str) -> UserProfile:
    """Creates an account and mails its owner a link to set a password.

    Raises InviteError and leaves nothing behind when the mail cannot be sent.
    The link goes to the invited address only and is never shown to whoever
    sent the invitation: it would let them set the password of somebody else's
    account.
    """
    from payglue_backend.authn.lifecycle_emails import _SIGN_OFF, _send_branded

    if not app_base():
        raise InviteError(
            "Invitations need a link to this dashboard. Enter its address under "
            "Settings, System, or set PUBLIC_APP_BASE_URL."
        )
    with transaction.atomic():
        profile = create_user(email, secrets.token_urlsafe(32))
        days = settings.PASSWORD_RESET_TIMEOUT // 86400
        body = (
            f"Hi,\n\n{invited_by} invited you to the publication \"{tenant_slug}\" on PayGlue OS.\n\n"
            f"Set a password to get in:\n{password_link(profile)}\n\n"
            f"The link works once and for {days} days. After that, use \"Forgot password\" on the "
            "sign-in page to get a new one.\n\n" + _SIGN_OFF
        )
        try:
            _send_branded(f"You were invited to {tenant_slug}", body, [profile.email])
        except Exception as exc:
            logger.exception("Invitation could not be sent")
            raise InviteError(
                "The invitation could not be sent, so nobody was added. "
                "Check the mail settings of this installation."
            ) from exc
    return profile
