# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The address the dashboard shows has to work without a proxy in front."""
import json
from unittest import mock

import pytest
from django.test import Client

from payglue_backend.tenants.models import Tenant
from payglue_backend.webhooks.models import WebhookInboundEvent
from payglue_backend.webhooks.wiring import get_supported_payment_provider_keys

pytestmark = pytest.mark.django_db


@pytest.fixture
def tenant() -> Tenant:
    return Tenant.objects.create(
        slug="acme", schema_name="acme", webhook_secret="key-of-acme", status=Tenant.Status.ACTIVE
    )


def _post(url: str):
    with mock.patch("payglue_backend.webhooks.views.process_inbound_webhook_event.delay"):
        return Client().post(url, json.dumps({"id": "1"}), content_type="application/json")


@pytest.mark.parametrize("provider", sorted(get_supported_payment_provider_keys()))
def test_every_provider_reaches_the_publication(tenant: Tenant, provider: str) -> None:
    response = _post(f"/webhooks/{provider}?tenant=acme&key=key-of-acme")

    assert response.status_code in (200, 202)
    assert WebhookInboundEvent.objects.filter(tenant_slug="acme", provider=provider).count() == 1


@pytest.mark.parametrize(
    "query",
    ["", "?tenant=acme", "?tenant=acme&key=wrong", "?tenant=other&key=key-of-acme",
     "?tenant=acme/../other&key=key-of-acme", "?tenant=acme&key=a/b"],
)
def test_nothing_is_stored_without_the_right_key(tenant: Tenant, query: str) -> None:
    assert _post(f"/webhooks/polar{query}").status_code == 404
    assert not WebhookInboundEvent.objects.exists()
