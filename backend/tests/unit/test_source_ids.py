# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""A purchase and its ending carry the same id, for every provider.

If they did not, the purchase could never be ended again and would keep access
alive that nobody pays for. Dodo, Gumroad and Digistore24 use captured
deliveries, the others follow the shape the provider documents.
"""
import json
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import parse_qsl, urlencode

import pytest

from payglue_backend.core.models import TenantContext
from payglue_backend.webhooks.adapters.creem import CreemPaymentAdapter
from payglue_backend.webhooks.adapters.digistore24 import Digistore24PaymentAdapter
from payglue_backend.webhooks.adapters.dodo import DodoPaymentAdapter
from payglue_backend.webhooks.adapters.gumroad import GumroadPaymentAdapter
from payglue_backend.webhooks.adapters.kofi import KofiPaymentAdapter
from payglue_backend.webhooks.adapters.paddle import PaddlePaymentAdapter
from payglue_backend.webhooks.adapters.patreon import PatreonPaymentAdapter
from payglue_backend.webhooks.adapters.paypal import PayPalPaymentAdapter
from payglue_backend.webhooks.adapters.polar import PolarPaymentAdapter

CTX = TenantContext(tenant_slug="tenant-a")
NOW = datetime(2026, 12, 25, 12, 0, tzinfo=UTC)
FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
CUSTOMER = {"id": "cus_1", "email": "reader@example.com"}


class _Credentials:
    def get_credentials(self, tenant_ctx, provider_key):
        return {}


def _parse(adapter, body, headers=None):
    raw = body if isinstance(body, bytes) else json.dumps(body).encode()
    return adapter(credential_provider=_Credentials(), now=lambda: NOW).parse_event(
        raw, headers or {}, CTX
    )


@pytest.fixture(autouse=True)
def _no_database(monkeypatch):
    monkeypatch.setattr(PolarPaymentAdapter, "_is_test_event", staticmethod(lambda *a: False))
    monkeypatch.setattr(PaddlePaymentAdapter, "_resolve_customer_email", lambda *a: "reader@example.com")


def _polar(kind, data):
    return {"id": "evt_1", "type": kind, "timestamp": "2026-12-25T10:00:00Z", "data": data}


def _polar_order(**extra):
    return _polar(
        "order.paid",
        {"id": "ord_1", "customer": CUSTOMER, "product": {"id": "p"}, "items": [{"amount": 1}], **extra},
    )


def test_polar() -> None:
    ending = _parse(
        PolarPaymentAdapter,
        _polar("subscription.revoked", {"id": "sub_1", "customer": CUSTOMER, "product": {"id": "p"}}),
    )
    assert ending.source_id == "sub_1"
    assert _parse(PolarPaymentAdapter, _polar_order(subscription_id="sub_1")).source_id == "sub_1"
    assert _parse(PolarPaymentAdapter, _polar_order(subscription={"id": "sub_1"})).source_id == "sub_1"
    assert _parse(PolarPaymentAdapter, _polar_order(billing_reason="purchase")).source_id == "ord_1"
    # Belongs to a subscription, but does not say which: no id, no guess.
    assert _parse(PolarPaymentAdapter, _polar_order(billing_reason="subscription_cycle")).source_id is None
    assert _parse(PolarPaymentAdapter, _polar_order()).source_id is None


def _creem(kind, **obj):
    return {"id": "evt_1", "eventType": kind, "object": {"customer": CUSTOMER, "product": {"id": "p"}, **obj}}


def test_creem() -> None:
    def source(kind, **obj):
        return _parse(CreemPaymentAdapter, _creem(kind, **obj)).source_id

    assert source("subscription.canceled", id="sub_1") == "sub_1"
    assert source("subscription.paid", id="sub_1") == "sub_1"
    assert source("checkout.completed", id="ch_1", subscription={"id": "sub_1"}) == "sub_1"
    assert source("checkout.completed", id="ch_1", subscription="sub_1") == "sub_1"
    assert source("checkout.completed", id="ch_1", order={"id": "ord_1", "type": "onetime"}) == "ord_1"
    assert source("checkout.completed", id="ch_1", order={"id": "ord_1", "type": "recurring"}) is None
    assert source("checkout.completed", id="ch_1", order={"id": "ord_1"}) is None


def test_creem_only_the_subscription_itself_names_everything() -> None:
    assert _parse(CreemPaymentAdapter, _creem("subscription.paid", id="sub_1")).names_whole_source
    assert not _parse(
        CreemPaymentAdapter, _creem("checkout.completed", id="ch_1", subscription="sub_1")
    ).names_whole_source


def test_paddle() -> None:
    def source(kind, **data):
        data = {"customer_id": "ctm_1", "items": [{"price": {"product_id": "p", **data.pop("price", {})}}], **data}
        event = _parse(PaddlePaymentAdapter, {"event_id": "evt_1", "event_type": kind, "data": data})
        assert event.names_whole_source is False
        return event.source_id

    assert source("subscription.canceled", id="sub_1") == "sub_1"
    assert source("transaction.completed", id="txn_1", subscription_id="sub_1") == "sub_1"
    assert source("transaction.completed", id="txn_1", price={"billing_cycle": None}) == "txn_1"
    assert source("transaction.completed", id="txn_1", subscription_id=None) is None
    assert source("transaction.completed", id="txn_1", price={"billing_cycle": {"interval": "month"}}) is None


def test_paypal() -> None:
    def source(kind):
        resource = {"id": "I-1", "plan_id": "P-1", "subscriber": {"email_address": "reader@example.com"}}
        return _parse(PayPalPaymentAdapter, {"id": "WH-1", "event_type": kind, "resource": resource}).source_id

    assert source("BILLING.SUBSCRIPTION.ACTIVATED") == source("BILLING.SUBSCRIPTION.EXPIRED") == "I-1"


def test_patreon() -> None:
    def source(trigger, status):
        body = {
            "data": {
                "id": "m_1",
                "attributes": {"patron_status": status, "email": "reader@example.com"},
                "relationships": {"currently_entitled_tiers": {"data": [{"id": "t_1"}]}},
            }
        }
        return _parse(PatreonPaymentAdapter, body, {"X-Patreon-Event": trigger}).source_id

    assert source("members:pledge:create", "active_patron") == "m_1"
    assert source("members:pledge:delete", "former_patron") == "m_1"


def _dodo(name):
    return _parse(DodoPaymentAdapter, (FIXTURES / "dodo" / name).read_bytes(), {"webhook-id": "msg_1"})


def test_dodo() -> None:
    started = _dodo("subscription_active.json").source_id
    assert started
    assert _dodo("subscription_renewed_first.json").source_id == started
    assert _dodo("subscription_cancelled_immediately.json").source_id == started
    assert _dodo("payment_succeeded_one_time.json").source_id.startswith("pay_")


def _gumroad_sale(**fields):
    body = {"sale_id": "sale_1", "email": "reader@example.com", "product_id": "p", **fields}
    return _parse(GumroadPaymentAdapter, urlencode(body).encode()).source_id


def test_gumroad() -> None:
    ended = _parse(GumroadPaymentAdapter, (FIXTURES / "gumroad" / "subscription_ended.txt").read_bytes())
    fields = dict(parse_qsl((FIXTURES / "gumroad" / "subscription_ended.txt").read_text()))

    assert ended.source_id == fields["subscription_id"]
    assert _gumroad_sale(subscription_id=fields["subscription_id"], recurrence="yearly") == ended.source_id
    assert _gumroad_sale() == "sale_1"
    assert _gumroad_sale(recurrence="monthly") is None


def test_digistore24() -> None:
    def event(name):
        return _parse(Digistore24PaymentAdapter, (FIXTURES / "digistore24" / name).read_bytes())

    paid, refunded = event("on_payment_test_subscription.txt"), event("on_refund_test_subscription.txt")
    assert paid.source_id and paid.source_id == refunded.source_id
    assert refunded.ends_whole_source is False
    assert paid.names_whole_source is False


def test_kofi_notes_only_purchases_that_never_have_to_end() -> None:
    def source(**fields):
        data = {"type": "Subscription", "email": "reader@example.com", "kofi_transaction_id": "k_1", **fields}
        return _parse(KofiPaymentAdapter, urlencode({"data": json.dumps(data)}).encode()).source_id

    assert source(type="Shop Order") == "k_1"
    assert source(is_subscription_payment=True) is None
