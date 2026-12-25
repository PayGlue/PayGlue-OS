# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md

"""Proof that a Creem checkout was started by our own Plans page.

Creem copies checkout metadata into the signed `checkout.completed` webhook,
but Creem payment links let the buyer set that metadata in the URL. The
webhook signature therefore proves the event came from Creem, not who wrote
the metadata. The Plans page signs the tag, and the webhook acts on it only
when that signature checks out.

The signature covers everything the webhook acts on: the billing account, the
subscription to cancel, the product, live or sandbox mode, and the time the
tag stops counting. A tag that gets into other hands can therefore neither
move the account to another product nor be kept for later.

The email address is left out on purpose. A customer may pay with a different
address than the one they sign in with.
"""

from __future__ import annotations

import json
import time
from typing import Any

from django.core import signing
from django.utils.crypto import constant_time_compare

DASHBOARD_SOURCE = "dashboard_upgrade"
SIGNATURE_KEY = "tag_signature"
EXPIRES_KEY = "tag_expires_at"
# Time to finish the checkout, plus the 24 hours in which Creem repeats a
# webhook that could not be delivered.
TAG_LIFETIME_SECONDS = 3 * 24 * 60 * 60
_SALT = "payglue.creem.dashboard-checkout.v2"


def _signature(*, account: Any, previous: Any, product: str, sandbox: bool, expires: Any) -> str:
    # Creem hands metadata back as it likes, a number may return as a string.
    # A JSON list keeps the values apart whatever they contain.
    value = json.dumps(
        [
            str(account or ""),
            str(previous or ""),
            product,
            "sandbox" if sandbox else "live",
            str(expires),
        ]
    )
    return signing.Signer(salt=_SALT).signature(value)


def dashboard_checkout_metadata(
    billing_account_id: int | None,
    previous_subscription_id: str | None = None,
    *,
    product_id: str,
    sandbox: bool = False,
) -> dict[str, str | int | None]:
    """Metadata for a checkout created on the server for a signed-in user."""
    expires = int(time.time()) + TAG_LIFETIME_SECONDS
    metadata: dict[str, str | int | None] = {
        "source": DASHBOARD_SOURCE,
        "billing_account_id": billing_account_id,
        EXPIRES_KEY: expires,
        SIGNATURE_KEY: _signature(
            account=billing_account_id,
            previous=previous_subscription_id,
            product=product_id,
            sandbox=sandbox,
            expires=expires,
        ),
    }
    if previous_subscription_id:
        metadata["previous_subscription_id"] = previous_subscription_id
    return metadata


def is_signed_dashboard_checkout(metadata: Any, *, product_id: str, sandbox: bool) -> bool:
    """Whether `dashboard_checkout_metadata` wrote this for this very checkout.

    `product_id` and `sandbox` come from the delivery, not from the metadata:
    what was bought, and which webhook secret verified it.
    """
    if not isinstance(metadata, dict):
        return False
    if metadata.get("source") != DASHBOARD_SOURCE or not metadata.get("billing_account_id"):
        return False
    provided = metadata.get(SIGNATURE_KEY)
    if not isinstance(provided, str) or not provided or not product_id:
        return False
    expires = metadata.get(EXPIRES_KEY)
    expected = _signature(
        account=metadata.get("billing_account_id"),
        previous=metadata.get("previous_subscription_id"),
        product=product_id,
        sandbox=sandbox,
        expires=expires,
    )
    if not constant_time_compare(expected, provided):
        return False
    # Signed by us, so it is a number.
    return time.time() < int(expires)
