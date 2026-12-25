# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""Creem payment links accept metadata from the buyer, so a dashboard tag in a
checkout.completed webhook counts only with our own signature on it."""
import hashlib
import hmac
import json

import pytest
from django.test import Client

from payglue_backend.authn.checkout_tag import (
    EXPIRES_KEY,
    SIGNATURE_KEY,
    TAG_LIFETIME_SECONDS,
    dashboard_checkout_metadata,
    is_signed_dashboard_checkout,
)
from payglue_backend.tenants.models import BillingAccount, Plan, UserProfile

pytestmark = pytest.mark.django_db

WEBHOOK_URL = "/api/v1/auth/webhooks/creem-checkout"


@pytest.fixture
def cancelled(monkeypatch: pytest.MonkeyPatch, settings) -> list[str]:
    settings.CREEM_WEBHOOK_SECRET = "whsec_test"
    settings.CREEM_SANDBOX_WEBHOOK_SECRET = ""
    settings.CREEM_API_KEY = "sk_live"
    calls: list[str] = []
    monkeypatch.setattr(
        "payglue_backend.authn.views.cancel_creem_subscription",
        lambda subscription_id, *args, **kwargs: calls.append(subscription_id),
    )
    return calls


def _account(name: str) -> BillingAccount:
    owner = UserProfile.objects.create(firebase_uid=f"uid-{name}", email=f"{name}@example.com")
    return BillingAccount.objects.create(
        owner=owner,
        plan=Plan.objects.get(key="agency"),
        creem_customer_id=f"cust_{name}",
        creem_subscription_id=f"sub_{name}",
    )


def _product(plan: str = "solo") -> str:
    return Plan.objects.get(key=plan).creem_product_id


def _tag(account_id: int, previous: str | None = None, plan: str = "solo", sandbox: bool = False) -> dict:
    return dashboard_checkout_metadata(
        account_id, previous, product_id=_product(plan), sandbox=sandbox
    )


def _buy_solo(metadata: dict, email: str = "attacker@example.com", secret: bytes = b"whsec_test"):
    body = {
        "eventType": "checkout.completed",
        "object": {
            "id": "ch_1",
            "customer": {"id": "cust_attacker", "email": email},
            "product": {"id": _product()},
            "subscription": {"id": "sub_attacker"},
            "metadata": metadata,
        },
    }
    raw = json.dumps(body).encode("utf-8")
    signature = hmac.new(secret, raw, hashlib.sha256).hexdigest()
    return Client().post(
        WEBHOOK_URL, data=raw, content_type="application/json", HTTP_CREEM_SIGNATURE=signature
    )


def _assert_untouched(account: BillingAccount) -> None:
    before = (account.creem_customer_id, account.creem_subscription_id)
    account.refresh_from_db()
    assert account.plan.key == "agency"
    assert (account.creem_customer_id, account.creem_subscription_id) == before
    assert account.downgrade_detected_at is None


@pytest.mark.parametrize("email", ["attacker@example.com", "victim@example.com"])
@pytest.mark.parametrize("signature", [None, "", "forged"])
def test_forged_tag_changes_nothing(cancelled, email, signature) -> None:
    victim = _account("victim")
    # Payment link query values arrive as strings.
    metadata = {
        "source": "dashboard_upgrade",
        "billing_account_id": str(victim.id),
        "previous_subscription_id": "sub_someone_else",
    }
    if signature is not None:
        metadata[SIGNATURE_KEY] = signature

    assert _buy_solo(metadata, email).status_code == 200

    _assert_untouched(victim)
    assert cancelled == []


def test_signature_from_another_account_cannot_be_reused(cancelled) -> None:
    victim, attacker = _account("victim"), _account("attacker")
    metadata = _tag(attacker.id) | {"billing_account_id": str(victim.id)}

    assert _buy_solo(metadata).status_code == 200

    _assert_untouched(victim)
    assert cancelled == []


def test_signature_covers_the_subscription_to_cancel(cancelled) -> None:
    victim, attacker = _account("victim"), _account("attacker")
    metadata = _tag(attacker.id, "sub_attacker_old") | {
        "previous_subscription_id": victim.creem_subscription_id
    }

    assert _buy_solo(metadata).status_code == 200

    assert cancelled == []


def test_signed_tag_survives_the_id_coming_back_as_a_string(cancelled) -> None:
    account = _account("owner")
    metadata = _tag(account.id, "sub_owner")
    metadata["billing_account_id"] = str(account.id)
    metadata[EXPIRES_KEY] = str(metadata[EXPIRES_KEY])

    assert _buy_solo(metadata, "owner@example.com").status_code == 200

    account.refresh_from_db()
    assert account.plan.key == "solo"
    assert account.creem_subscription_id == "sub_attacker"
    assert cancelled == ["sub_owner"]


def test_a_tag_for_one_product_does_not_count_for_another(cancelled) -> None:
    victim = _account("victim")

    assert _buy_solo(_tag(victim.id, plan="agency")).status_code == 200

    _assert_untouched(victim)
    assert cancelled == []


def test_a_live_tag_does_not_count_for_a_sandbox_payment(cancelled, settings, monkeypatch) -> None:
    settings.CREEM_SANDBOX_WEBHOOK_SECRET = "whsec_sandbox"
    settings.CREEM_SANDBOX_API_KEY = "sk_sandbox"
    victim = _account("victim")

    assert _buy_solo(_tag(victim.id), secret=b"whsec_sandbox").status_code == 200

    _assert_untouched(victim)
    assert cancelled == []


def test_an_expired_tag_does_not_count(cancelled, monkeypatch) -> None:
    victim = _account("victim")
    metadata = _tag(victim.id)
    later = metadata[EXPIRES_KEY]
    monkeypatch.setattr("payglue_backend.authn.checkout_tag.time.time", lambda: later)

    assert _buy_solo(metadata).status_code == 200

    _assert_untouched(victim)
    assert cancelled == []


def test_the_expiry_cannot_be_moved(cancelled) -> None:
    victim = _account("victim")
    metadata = _tag(victim.id)
    metadata[EXPIRES_KEY] += TAG_LIFETIME_SECONDS

    assert _buy_solo(metadata).status_code == 200

    _assert_untouched(victim)


@pytest.mark.parametrize("expires", [None, "", "soon", [], 0])
def test_a_broken_expiry_is_refused_and_does_not_crash(cancelled, expires) -> None:
    victim = _account("victim")

    assert _buy_solo(_tag(victim.id) | {EXPIRES_KEY: expires}).status_code == 200

    _assert_untouched(victim)


def test_values_cannot_move_across_the_boundary() -> None:
    metadata = _tag(12, "sub_x")
    ours = {"product_id": _product(), "sandbox": False}
    assert is_signed_dashboard_checkout(metadata, **ours)

    for account, previous in [
        ("12:sub_x", ""),
        ("1", "2:sub_x"),
        ("12:", "sub_x"),
        ("12", ":sub_x"),
        ('12", "sub_x', ""),
    ]:
        moved = metadata | {"billing_account_id": account, "previous_subscription_id": previous}
        assert not is_signed_dashboard_checkout(moved, **ours)
