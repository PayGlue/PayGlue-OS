# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The licence of this installation.

Up to three publications are free and need no licence. Nothing here contacts
anybody then. With a licence, the licence service is asked when the end date is
reached, before a publication beyond the free three is created and when somebody
opens the Editions page. The edition can have changed since, the key stays the
same then. The service gets the key and the random installation id. Only moving a key from another installation
also sends the email address it was bought with.

A licence that has ended switches nothing off. Every publication keeps running,
only new ones beyond the free three have to wait for a renewal. The same goes
for a licence service that cannot be reached: that never ends a licence.
"""
import json
import logging
from dataclasses import dataclass
from datetime import datetime, timedelta
from urllib import error, request

from django.conf import settings
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from payglue_backend.installation.models import Installation
from payglue_backend.webhooks.credentials import FernetCipher

logger = logging.getLogger(__name__)

FREE_PUBLICATION_LIMIT = 3
# Publications per plan, None for any number.
PLANS: dict[str, int | None] = {"growth": 20, "agency": None}
BILLING_PERIODS = ("monthly", "yearly")

# How long a licence counts after its end date while the licence service cannot
# be reached.
GRACE = timedelta(days=30)
# Between two questions about the same end date. Close together in the first
# days, because a renewal can arrive a little late, then once a day.
RETRY_AFTER = timedelta(minutes=10)
RETRY_LATER = timedelta(days=1)
RETRY_ADDING = timedelta(minutes=1)
RETRY_LOOKING = timedelta(seconds=10)
RENEWAL_WINDOW = timedelta(days=3)
TIMEOUT_SECONDS = 8
# Only contacted for a licence, never by an installation of the Community edition.
SERVICE_URL = "https://license.payglue.io"

MESSAGES = {
    "in_use": "This licence is used by another installation.",
    "wrong_email": "The licence was bought with a different email address. Use the one your receipt was sent to.",
    "foreign_key": "This key belongs to a different product.",
    "invalid_key": "This key does not exist. Copy it from your receipt.",
    "expired": "This key has reached its end date.",
    "disabled": "This key was switched off.",
    "unknown_checkout": "This purchase was not started here.",
}


class LicenceError(Exception):
    """The licence service said no. The message can be shown as it is."""

    def __init__(self, code: str) -> None:
        super().__init__(MESSAGES.get(code, "The licence service did not accept this."))
        self.code = code


class LicenceServiceUnavailable(Exception):
    def __init__(self) -> None:
        super().__init__(
            "The licence service cannot be reached right now. Nothing was changed, please try again later."
        )


@dataclass(frozen=True)
class Grant:
    """What the licence service answers for a key that is valid here."""

    key: str
    instance_id: str
    plan: str
    billing: str
    expires_at: datetime | None


def _ask(path: str, body: dict[str, object]) -> dict[str, object]:
    req = request.Request(
        f"{settings.LICENCE_SERVICE_URL or SERVICE_URL}/v1/{path}",
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json", "User-Agent": "PayGlue-OS"},
    )
    try:
        with request.urlopen(req, timeout=TIMEOUT_SECONDS) as response:
            answer = json.load(response)
    except error.HTTPError as exc:
        if exc.code >= 500 or exc.code == 429:
            raise LicenceServiceUnavailable() from None
        try:
            code = str(json.load(exc).get("error", ""))
        except (ValueError, AttributeError):
            code = ""
        # Without a reason this is not our licence service talking, but
        # something in between.
        if not code:
            raise LicenceServiceUnavailable() from None
        raise LicenceError(code) from None
    except (error.URLError, OSError, ValueError):
        raise LicenceServiceUnavailable() from None
    if not isinstance(answer, dict):
        raise LicenceServiceUnavailable()
    return answer


def _date(value: object) -> datetime | None:
    return parse_datetime(value) if isinstance(value, str) and value else None


def _grant(answer: dict[str, object]) -> Grant:
    plan = answer.get("plan")
    key = answer.get("key")
    instance_id = answer.get("instance_id")
    if plan not in PLANS or not isinstance(key, str) or not isinstance(instance_id, str):
        raise LicenceServiceUnavailable()
    return Grant(
        key=key,
        instance_id=instance_id,
        plan=str(plan),
        billing=str(answer.get("billing", "")),
        expires_at=_date(answer.get("expires_at")),
    )


def _store(installation: Installation, grant: Grant, checkout_id: str = "") -> None:
    installation.licence_key_enc = FernetCipher().encrypt(grant.key)
    installation.licence_instance_id = grant.instance_id
    installation.licence_plan = grant.plan
    installation.licence_billing = grant.billing
    installation.licence_expires_at = grant.expires_at
    installation.licence_state = Installation.LicenceState.ACTIVE
    installation.licence_checked_at = timezone.now()
    installation.licence_checkout_id = checkout_id
    installation.save()


def start_checkout(installation: Installation, plan: str, billing: str, return_url: str) -> str:
    answer = _ask(
        "checkout",
        {
            "installation": installation.installation_id,
            "plan": plan,
            "billing": billing,
            "return_url": return_url,
        },
    )
    url = answer.get("url")
    if not isinstance(url, str) or not url.startswith("https://"):
        raise LicenceServiceUnavailable()
    return url


def claim_purchase(installation: Installation, checkout_id: str) -> bool:
    """Fetch the licence of a purchase. False while the payment is not through."""
    if installation.licence_checkout_id == checkout_id and is_active(installation):
        return True
    answer = _ask(
        "claim", {"installation": installation.installation_id, "checkout_id": checkout_id}
    )
    if answer.get("pending"):
        return False
    _replace(installation, _grant(answer), checkout_id)
    return True


def enter_key(installation: Installation, key: str, buyer_email: str = "") -> None:
    """With the address it was bought with, a key in use elsewhere moves here."""
    body: dict[str, object] = {"installation": installation.installation_id, "key": key}
    if buyer_email:
        body |= {"move": True, "email": buyer_email}
    _replace(installation, _grant(_ask("activate", body)))


def _replace(installation: Installation, grant: Grant, checkout_id: str = "") -> None:
    """Take a new key and free the one used so far."""
    old_key, old_instance = _stored_key(installation), installation.licence_instance_id
    _store(installation, grant, checkout_id)
    if old_key and old_key != grant.key:
        try:
            _ask("deactivate", {"key": old_key, "instance_id": old_instance})
        except (LicenceError, LicenceServiceUnavailable) as exc:
            logger.info("licence: the previous key could not be freed: %s", exc)


def remove(installation: Installation) -> None:
    """Free the key, so it can be used on another installation."""
    key = _stored_key(installation)
    if key:
        try:
            _ask("deactivate", {"key": key, "instance_id": installation.licence_instance_id})
        except LicenceError:
            pass  # Not active here any more, which is what was asked for.
    for field in ("key_enc", "instance_id", "plan", "billing", "checkout_id"):
        setattr(installation, f"licence_{field}", "")
    installation.licence_state = Installation.LicenceState.NONE
    installation.licence_expires_at = None
    installation.licence_checked_at = None
    installation.save()


def billing_portal(installation: Installation) -> str:
    """Where invoices, card and cancellation are. Signed in for a purchase made
    here, otherwise the general sign-in by email."""
    if installation.licence_checkout_id:
        try:
            url = _ask(
                "portal",
                {
                    "installation": installation.installation_id,
                    "checkout_id": installation.licence_checkout_id,
                },
            ).get("url")
            if isinstance(url, str) and url.startswith("https://"):
                return url
        except (LicenceError, LicenceServiceUnavailable):
            pass
    return "https://creem.io/portal/login"


def _stored_key(installation: Installation) -> str:
    if not installation.licence_key_enc:
        return ""
    try:
        return FernetCipher().decrypt(installation.licence_key_enc)
    except ValueError:
        logger.error("licence: the stored key cannot be read with the current encryption key")
        return ""


def key_end(installation: Installation) -> str:
    return _stored_key(installation)[-5:]


def refresh(
    installation: Installation, *, beyond_free: bool = False, looking: bool = False
) -> None:
    """Ask whether the licence still counts, if there is a reason to.

    The reasons are an end date that has passed, with beyond_free a new
    publication that needs the licence, and with looking somebody who wants to
    see where the licence stands, for example after changing the edition.
    """
    if not installation.licence_key_enc:
        return
    now = timezone.now()
    end = installation.licence_expires_at
    due = installation.licence_state != Installation.LicenceState.ACTIVE or (
        end is not None and end <= now
    )
    asked = installation.licence_checked_at
    late = end is None or now - end > RENEWAL_WINDOW
    pause = RETRY_LATER if late else RETRY_AFTER
    if beyond_free:
        # Always for a licence that counts, now and then for one that ended.
        due, pause = True, RETRY_ADDING if due else timedelta(0)
    elif looking:
        due, pause = True, RETRY_LOOKING
    if not due or (asked is not None and now - asked < pause):
        return

    key = _stored_key(installation)
    if not key:
        return
    try:
        answer = _ask("validate", {"key": key, "instance_id": installation.licence_instance_id})
    except LicenceError as exc:
        # Only an answer about the key itself changes anything.
        if exc.code != "invalid_key":
            logger.warning("licence: the check was refused: %s", exc.code)
            return
        state = Installation.LicenceState.RELEASED
    except LicenceServiceUnavailable:
        Installation.objects.filter(pk=installation.pk).update(licence_checked_at=now)
        installation.licence_checked_at = now
        return
    else:
        state = str(answer.get("status", ""))
        if state not in Installation.LicenceState.values or not state:
            return
        installation.licence_expires_at = _date(answer.get("expires_at"))
        if answer.get("plan") in PLANS:
            installation.licence_plan = str(answer["plan"])
            installation.licence_billing = str(answer.get("billing", ""))
    installation.licence_state = state
    installation.licence_checked_at = now
    installation.save(
        update_fields=[
            "licence_state",
            "licence_plan",
            "licence_billing",
            "licence_expires_at",
            "licence_checked_at",
            "updated_at",
        ]
    )


def is_active(installation: Installation) -> bool:
    if installation.licence_state != Installation.LicenceState.ACTIVE:
        return False
    end = installation.licence_expires_at
    return end is None or timezone.now() < end + GRACE


def publication_limit(installation: Installation) -> int | None:
    """Publications this installation may have, or None for any number."""
    if is_active(installation) and installation.licence_plan in PLANS:
        return PLANS[installation.licence_plan]
    return FREE_PUBLICATION_LIMIT
