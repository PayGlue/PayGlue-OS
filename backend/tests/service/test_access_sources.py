# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""An ending takes away only the access no other running purchase pays for."""
from datetime import UTC, datetime
from io import StringIO

import pytest
from django.core.management import call_command
from django.utils import timezone

from payglue_backend.core.errors import AccessStillPaidError
from payglue_backend.core.models import (
    CanonicalCustomer,
    CanonicalLineItem,
    CanonicalPaymentEvent,
    TenantContext,
)
from payglue_backend.tenants.models import Tenant
from payglue_backend.webhooks import tasks, wiring
from payglue_backend.webhooks.models import AccessSource, ProductMapping, WebhookInboundEvent
from payglue_backend.webhooks.resolver import DbProductMappingResolver
from payglue_backend.webhooks.test_events import run_mapping_test

pytestmark = pytest.mark.django_db

CTX = TenantContext(tenant_slug="tenant-a")
READER = "reader@example.com"


@pytest.fixture(autouse=True)
def connected():
    """Every provider the tests use is connected, in both publications."""
    credentials = wiring.get_credential_provider()
    for tenant in ("tenant-a", "tenant-b"):
        for provider in ("creem", "paypal", "patreon", "digistore24"):
            credentials.set_credentials(
                TenantContext(tenant_slug=tenant), provider, {"api_key": "test"}
            )
    return credentials


def _rule(product: str, key: str, provider: str = "creem", tenant: str = "tenant-a") -> ProductMapping:
    return ProductMapping.objects.create(
        tenant_slug=tenant,
        payment_provider=provider,
        event_type="order.paid",
        external_product_id=product,
        entitlement_key=key,
        action="grant",
        quantity=1,
        is_active=True,
    )


_ids = iter(range(1, 10_000))


def _event(kind, source, *products, provider="creem", email=READER, event_id=None, **extra):
    return CanonicalPaymentEvent(
        provider=provider,
        provider_event_id=event_id or f"evt_{next(_ids)}",
        event_type=kind,
        occurred_at=datetime(2026, 12, 25, tzinfo=UTC),
        customer=CanonicalCustomer(email=email),
        line_items=tuple(
            CanonicalLineItem(external_product_id=p, quantity=1, amount_minor=0, currency="EUR")
            for p in products
        ),
        status="x",
        source_id=source,
        **extra,
    )


def _resolve(event, ctx=CTX) -> list[tuple[str, str]]:
    return [(i.action, i.entitlement_key) for i in DbProductMappingResolver().resolve(event, ctx)]


def _buy(source, *products, **kw):
    return _resolve(_event("order.paid", source, *products, **kw))


def _end(source, *products, **kw):
    return _resolve(_event("subscription.revoked", source, *products, **kw))


def test_a_stranger_who_buys_with_the_readers_address_and_cancels_takes_nothing_away() -> None:
    _rule("member", "member")
    _buy("sub_reader", "member")
    _buy("sub_stranger", "member", email="Reader@Example.com ")

    with pytest.raises(AccessStillPaidError):
        _end("sub_stranger", "member")

    assert _end("sub_reader", "member") == [("revoke", "member")]


def test_both_purchases_of_a_double_purchase_have_to_end() -> None:
    _rule("member", "member")
    _buy("sub_1", "member")
    _buy("sub_2", "member")

    with pytest.raises(AccessStillPaidError):
        _end("sub_1", "member")
    assert _end("sub_2", "member") == [("revoke", "member")]


def test_a_purchase_at_another_provider_keeps_the_same_access() -> None:
    _rule("member", "member")
    _rule("plan_1", "member", provider="paypal")
    _buy("sub_1", "member")
    _buy("I-1", "plan_1", provider="paypal")

    with pytest.raises(AccessStillPaidError):
        _end("sub_1", "member")
    assert _end("I-1", "plan_1", provider="paypal") == [("revoke", "member")]


def test_a_purchase_by_somebody_else_or_at_another_publication_does_not_count() -> None:
    _rule("member", "member")
    _rule("member", "member", tenant="tenant-b")
    _buy("sub_1", "member")
    _buy("sub_2", "member", email="other@example.com")
    _resolve(_event("order.paid", "sub_3", "member"), TenantContext(tenant_slug="tenant-b"))

    assert _end("sub_1", "member") == [("revoke", "member")]


def test_an_extra_purchase_is_left_alone_when_the_other_one_ends() -> None:
    _rule("member", "member")
    _rule("course", "course")
    _buy("sub_1", "member")
    _buy("ord_1", "course")

    assert _end("sub_1", "member") == [("revoke", "member")]
    assert AccessSource.objects.get(source_id="ord_1").ended_at is None


def test_a_change_of_plan_ends_the_old_plan_after_granting_the_new_one() -> None:
    _rule("basic", "basic")
    _rule("pro", "pro")
    _buy("sub_1", "basic", names_whole_source=True)
    change = _event("subscription.active", "sub_1", "pro", names_whole_source=True)

    assert _resolve(change) == [("grant", "pro"), ("revoke", "basic")]
    # Ghost was not reachable: the retry has to say the same again.
    assert _resolve(change) == [("grant", "pro"), ("revoke", "basic")]
    # The next renewal has nothing left to take away.
    assert _buy("sub_1", "pro", names_whole_source=True) == [("grant", "pro")]
    assert _end("sub_1", "pro") == [("revoke", "pro")]


def test_a_late_retry_of_the_old_plan_does_not_undo_the_change() -> None:
    _rule("basic", "basic")
    _rule("pro", "pro")
    old = _event("subscription.active", "sub_1", "basic", names_whole_source=True)
    _resolve(old)
    _buy("sub_1", "pro", names_whole_source=True)

    assert ("revoke", "pro") not in _resolve(old)
    assert AccessSource.objects.get(external_product_id="pro").ended_at is None
    assert AccessSource.objects.get(external_product_id="basic").ended_at is not None


def test_changing_back_to_the_first_plan_works() -> None:
    _rule("basic", "basic")
    _rule("pro", "pro")
    _buy("sub_1", "basic", names_whole_source=True)
    _buy("sub_1", "pro", names_whole_source=True)

    assert _buy("sub_1", "basic", names_whole_source=True) == [("grant", "basic"), ("revoke", "pro")]


def test_a_change_of_plan_keeps_what_another_purchase_pays_for() -> None:
    _rule("basic", "basic")
    _rule("pro", "pro")
    _buy("sub_1", "basic", names_whole_source=True)
    _buy("sub_2", "basic", names_whole_source=True)

    assert _buy("sub_1", "pro", names_whole_source=True) == [("grant", "pro")]


def test_a_change_to_a_product_without_a_rule_takes_nothing_away() -> None:
    _rule("basic", "basic")
    _buy("sub_1", "basic", names_whole_source=True)

    assert _buy("sub_1", "unknown", names_whole_source=True) == []
    assert AccessSource.objects.get().ended_at is None


def test_a_payment_that_may_not_name_everything_ends_nothing() -> None:
    _rule("basic", "basic")
    _rule("addon", "addon")
    _buy("sub_1", "basic")

    assert _buy("sub_1", "addon") == [("grant", "addon")]
    assert sorted(_end("sub_1", "basic")) == [("revoke", "addon"), ("revoke", "basic")]


def test_the_same_ending_twice_gives_the_same_answer() -> None:
    _rule("member", "member")
    _buy("sub_1", "member")
    ending = _event("subscription.revoked", "sub_1", "member")

    assert _resolve(ending) == [("revoke", "member")]
    assert _resolve(ending) == [("revoke", "member")]


def test_a_late_retry_of_the_purchase_does_not_reopen_it() -> None:
    _rule("member", "member")
    purchase = _event("order.paid", "sub_1", "member")
    _resolve(purchase)
    _end("sub_1", "member")

    _resolve(purchase)

    assert AccessSource.objects.get().ended_at is not None


def test_a_subscription_that_starts_again_counts_again() -> None:
    _rule("member", "member")
    _buy("sub_1", "member")
    _end("sub_1", "member")
    _buy("sub_1", "member")

    assert AccessSource.objects.get().ended_at is None


def test_patreon_revokes_everything_except_what_another_provider_pays_for() -> None:
    _rule("tier_1", "member", provider="patreon")
    _rule("tier_2", "patron", provider="patreon")
    _rule("member", "member")
    _buy("m_1", "tier_1", "tier_2", provider="patreon", names_whole_source=True)
    _buy("sub_1", "member")

    assert _end("m_1", provider="patreon") == [("revoke", "patron")]


def test_a_refund_for_one_item_leaves_the_rest_of_the_order() -> None:
    _rule("1", "one", provider="digistore24")
    _rule("2", "two", provider="digistore24")
    _buy("ORDER", "1", "2", provider="digistore24")

    refund = _end("ORDER", "1", provider="digistore24", ends_whole_source=False)

    assert refund == [("revoke", "one")]
    assert AccessSource.objects.get(external_product_id="2").ended_at is None


def test_purchases_from_before_the_record_end_as_before() -> None:
    _rule("member", "member")

    assert _end("sub_old", "member") == [("revoke", "member")]
    assert _end(None, "member") == [("revoke", "member")]
    assert _buy(None, "member") == [("grant", "member")]
    assert not AccessSource.objects.exists()


def test_a_renamed_rule_still_protects_the_access() -> None:
    rule = _rule("member", "old-name")
    _buy("sub_1", "member")
    _buy("sub_2", "member")
    rule.entitlement_key = "new-name"
    rule.save()

    with pytest.raises(AccessStillPaidError):
        _end("sub_1", "member")


def test_a_provider_that_is_no_longer_connected_keeps_nothing_alive(connected) -> None:
    """Its endings do not arrive any more, so its purchases would run for good."""
    _rule("member", "member")
    _rule("plan_1", "member", provider="paypal")
    _buy("I-1", "plan_1", provider="paypal")
    _buy("sub_1", "member")
    connected.delete_credentials(CTX, "paypal")

    assert _end("sub_1", "member") == [("revoke", "member")]


def test_a_test_purchase_keeps_no_real_access_alive() -> None:
    _rule("member", "member")
    _buy("sub_real", "member")
    _buy("sub_test", "member", is_test=True)

    assert _end("sub_real", "member") == [("revoke", "member")]


def test_ending_a_test_purchase_leaves_real_access_alone() -> None:
    _rule("member", "member")
    _buy("sub_real", "member")
    _buy("sub_test", "member", is_test=True)

    with pytest.raises(AccessStillPaidError):
        _end("sub_test", "member", is_test=True)


def test_two_test_purchases_show_what_two_real_ones_would_do() -> None:
    _rule("member", "member")
    _buy("sub_1", "member", is_test=True)
    _buy("sub_2", "member", is_test=True)

    with pytest.raises(AccessStillPaidError):
        _end("sub_1", "member", is_test=True)


def test_the_reason_names_the_purchase_that_still_pays() -> None:
    _rule("member", "member")
    _buy("sub_1", "member")
    _buy("sub_2", "member")

    with pytest.raises(AccessStillPaidError, match=r"\(creem sub_2\)$"):
        _end("sub_1", "member")


def test_the_address_is_not_stored() -> None:
    _rule("member", "member")
    _buy("sub_1", "member")

    values = " ".join(str(v) for v in AccessSource.objects.values().get().values())
    assert "reader" not in values.lower()


def test_the_connection_test_leaves_no_trace(monkeypatch) -> None:
    class _Cms:
        def apply_entitlement(self, *args) -> None:
            return None

    monkeypatch.setattr("payglue_backend.webhooks.wiring.get_cms_adapter", lambda key: _Cms())

    assert run_mapping_test(_rule("member", "member"), READER)["ok"] is True
    assert not AccessSource.objects.exists()


def test_the_event_log_says_why_the_access_stayed(monkeypatch) -> None:
    Tenant.objects.create(schema_name="tenant-a", slug="tenant-a")
    event = WebhookInboundEvent.objects.create(
        tenant_slug="tenant-a",
        provider="creem",
        status=WebhookInboundEvent.Status.RECEIVED,
        payload_raw=b"{}",
        endpoint_path="/x/",
    )

    class _Orchestrator:
        def process_webhook(self, **kwargs):
            raise AccessStillPaidError("access stays: another running purchase")

    monkeypatch.setattr(tasks.wiring, "get_webhook_orchestrator", lambda: _Orchestrator())
    monkeypatch.setattr(tasks.wiring, "get_tenant_cms_provider_key", lambda slug: "ghost")
    tasks.process_inbound_webhook_event(event.id)

    event.refresh_from_db()
    assert event.status == WebhookInboundEvent.Status.SKIPPED
    assert event.last_error.startswith("access stays")
    assert event.next_attempt_at is None


def test_the_purge_removes_ended_purchases_only() -> None:
    _rule("member", "member")
    _buy("sub_1", "member")
    _buy("sub_2", "member", email="other@example.com")
    long_ago = timezone.now() - timezone.timedelta(days=200)
    AccessSource.objects.update(created_at=long_ago)
    AccessSource.objects.filter(source_id="sub_2").update(ended_at=long_ago)

    call_command("purge_expired_logs", stdout=StringIO())

    assert [row.source_id for row in AccessSource.objects.all()] == ["sub_1"]


@pytest.mark.parametrize("scope", [[], ["--tenant", "tenant-a"]])
def test_erasing_a_customer_removes_their_purchases(scope) -> None:
    _rule("member", "member")
    _buy("sub_1", "member")
    _buy("sub_2", "member", email="other@example.com")

    call_command("erase_customer_pii", "--email", READER, "--dry-run", *scope, stdout=StringIO())
    assert AccessSource.objects.count() == 2
    call_command("erase_customer_pii", "--email", "READER@example.com", *scope, stdout=StringIO())

    assert [row.source_id for row in AccessSource.objects.all()] == ["sub_2"]
