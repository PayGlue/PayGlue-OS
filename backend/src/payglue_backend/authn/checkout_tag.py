# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md

"""Proof that a Creem checkout was started by our own Plans page.

Creem copies checkout metadata into the signed `checkout.completed` webhook,
but Creem payment links let the buyer set that metadata in the URL. The
webhook signature therefore proves the event came from Creem, not who wrote
the metadata. The Plans page adds an HMAC over the billing account and the
subscription it replaces, and the webhook acts on the tag only when that
signature checks out.
"""

from __future__ import annotations

from typing import Any

from django.core import signing
from django.utils.crypto import constant_time_compare

DASHBOARD_SOURCE = "dashboard_upgrade"
SIGNATURE_KEY = "tag_signature"
_SALT = "payglue.creem.dashboard-checkout"


def _signature(billing_account_id: Any, previous_subscription_id: Any) -> str:
    value = f"{billing_account_id or ''}:{previous_subscription_id or ''}"
    return signing.Signer(salt=_SALT).signature(value)


def dashboard_checkout_metadata(
    billing_account_id: int | None, previous_subscription_id: str | None = None
) -> dict[str, str | int | None]:
    """Metadata for a checkout created on the server for a signed-in user."""
    metadata: dict[str, str | int | None] = {
        "source": DASHBOARD_SOURCE,
        "billing_account_id": billing_account_id,
        SIGNATURE_KEY: _signature(billing_account_id, previous_subscription_id),
    }
    if previous_subscription_id:
        metadata["previous_subscription_id"] = previous_subscription_id
    return metadata


def is_signed_dashboard_checkout(metadata: Any) -> bool:
    """Whether this metadata was written by `dashboard_checkout_metadata`."""
    if not isinstance(metadata, dict):
        return False
    if metadata.get("source") != DASHBOARD_SOURCE or not metadata.get("billing_account_id"):
        return False
    provided = metadata.get(SIGNATURE_KEY)
    if not isinstance(provided, str) or not provided:
        return False
    expected = _signature(
        metadata.get("billing_account_id"), metadata.get("previous_subscription_id")
    )
    return constant_time_compare(expected, provided)
