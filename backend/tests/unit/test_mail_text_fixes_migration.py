"""PG-402 item 22: the migration that fixes four seeded lifecycle mail texts.

Run against the real model: the seeded wording is replaced, and a template
someone already rewrote in the mail editor stays exactly as it was.
"""

import importlib

import pytest
from django.apps import apps

from payglue_backend.tenants.models import LifecycleEmailTemplate

migration_module = importlib.import_module(
    "payglue_backend.tenants.migrations.0060_pg402_mail_text_fixes"
)

pytestmark = pytest.mark.django_db

SEEDED_WELCOME = (
    "Three things to get started:\n\n"
    "1. Connect your Ghost site: open Connections, then Ghost CMS\n"
    "2. Connect a payment provider: same menu, pick the one you use "
    "(Polar, Lemon Squeezy, PayPal, Gumroad, Paddle, Ko-fi, Patreon or Creem)\n"
    "3. Map your first product, so a purchase grants the right Ghost access\n"
)


def _set(trigger: str, subject: str, body: str) -> None:
    LifecycleEmailTemplate.objects.update_or_create(
        trigger=trigger, defaults={"subject": subject, "body": body}
    )


def _get(trigger: str) -> LifecycleEmailTemplate:
    return LifecycleEmailTemplate.objects.get(trigger=trigger)


def test_seeded_texts_are_fixed():
    _set("onboarding_welcome", "Welcome to PayGlue", SEEDED_WELCOME)
    _set(
        "downgrade",
        "Sorry to see you downgrade, $email",
        "Reply to this email and let us know -- we read every one.",
    )
    _set(
        "cancellation_reminder_15d",
        "15 days left",
        "If you'd like to keep everything, just resubscribe from your dashboard -- no data has been lost yet.",
    )
    _set(
        "owner_transfer_requested",
        "Transfer of $tenant",
        "Your billing stays with you -- after you confirm, you become the billing admin.",
    )

    migration_module.forwards(apps, None)

    welcome = _get("onboarding_welcome").body
    assert "Lemon Squeezy" not in welcome
    assert "2. Connect your payment provider: same menu, pick the one you sell with\n" in welcome
    assert welcome.startswith("Three things to get started:\n\n1. Connect your Ghost site")
    assert welcome.endswith("3. Map your first product, so a purchase grants the right Ghost access\n")

    downgrade = _get("downgrade")
    assert downgrade.subject == "Sorry to see you downgrade"
    assert downgrade.body == "Reply to this email and let us know, we read every one."

    assert _get("cancellation_reminder_15d").body.endswith(
        "from your dashboard. No data has been lost yet."
    )
    assert _get("owner_transfer_requested").body == (
        "Your billing stays with you. After you confirm, you become the billing admin."
    )
    for template in LifecycleEmailTemplate.objects.all():
        assert " -- " not in template.body


def test_edited_texts_are_left_alone():
    _set("onboarding_welcome", "Hello", "2. Connect Polar, it is the only one we use.")
    _set("downgrade", "We will miss you, $email", "Our own words -- kept on purpose.")

    migration_module.forwards(apps, None)

    assert _get("onboarding_welcome").body == "2. Connect Polar, it is the only one we use."
    downgrade = _get("downgrade")
    assert downgrade.subject == "We will miss you, $email"
    assert downgrade.body == "Our own words -- kept on purpose."
