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
    SIGNATURE_KEY,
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


def _buy_solo(metadata: dict, email: str = "attacker@example.com"):
    body = {
        "eventType": "checkout.completed",
        "object": {
            "id": "ch_1",
            "customer": {"id": "cust_attacker", "email": email},
            "product": {"id": Plan.objects.get(key="solo").creem_product_id},
            "subscription": {"id": "sub_attacker"},
            "metadata": metadata,
        },
    }
    raw = json.dumps(body).encode("utf-8")
    signature = hmac.new(b"whsec_test", raw, hashlib.sha256).hexdigest()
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
    metadata = dashboard_checkout_metadata(attacker.id) | {"billing_account_id": str(victim.id)}

    assert _buy_solo(metadata).status_code == 200

    _assert_untouched(victim)
    assert cancelled == []


def test_signature_covers_the_subscription_to_cancel(cancelled) -> None:
    victim, attacker = _account("victim"), _account("attacker")
    metadata = dashboard_checkout_metadata(attacker.id, "sub_attacker_old") | {
        "previous_subscription_id": victim.creem_subscription_id
    }

    assert _buy_solo(metadata).status_code == 200

    assert cancelled == []


def test_signed_tag_survives_the_id_coming_back_as_a_string(cancelled) -> None:
    account = _account("owner")
    metadata = dashboard_checkout_metadata(account.id, "sub_owner")
    metadata["billing_account_id"] = str(account.id)
    assert is_signed_dashboard_checkout(metadata)

    assert _buy_solo(metadata, "owner@example.com").status_code == 200

    account.refresh_from_db()
    assert account.plan.key == "solo"
    assert account.creem_subscription_id == "sub_attacker"
    assert cancelled == ["sub_owner"]
