# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""Which running purchases a member's access rests on.

Access in Ghost hangs on the email address and the product. Several purchases
can carry the same access: a reader who subscribed twice by mistake, two
providers that sell the same tier, or a stranger who bought with somebody
else's address. Ending one of them must not end the others, so every purchase
is noted here with the id of its subscription or order, and an ending first
looks for another purchase that is still running.

Purchases from before this table existed are not in it. They are added with
their next payment event. Until then their ending works as it always did.
"""
from collections.abc import Iterable
from dataclasses import dataclass, field

from django.db import transaction
from django.utils import timezone
from django.utils.crypto import salted_hmac

from payglue_backend.core.errors import MissingCredentialsError
from payglue_backend.core.models import CanonicalPaymentEvent, TenantContext
from payglue_backend.webhooks.models import AccessSource, ProductMapping


def member_key(tenant_slug: str, email: str) -> str:
    """Tells the members of one publication apart without storing who they are."""
    value = f"{tenant_slug}:{email.strip().lower()}"
    return salted_hmac("payglue.access_source", value, algorithm="sha256").hexdigest()


@dataclass(frozen=True)
class EndedProducts:
    # Products of this purchase that no longer give access.
    product_ids: frozenset[str] = frozenset()
    # Entitlements another running purchase of the member still pays for, with
    # the purchase that does, so the event log can name it.
    still_paid: dict[str, str] = field(default_factory=dict)


def record_purchase(
    event: CanonicalPaymentEvent, tenant_slug: str, granted: Iterable[tuple[str, str]]
) -> EndedProducts:
    """Note what this purchase carries, as (product id, entitlement key) pairs.

    Returns the products it carried before and no longer does, after a change
    of plan within the same subscription.
    """
    granted = list(granted)
    if not granted or not event.source_id or not event.customer.email:
        return EndedProducts()

    key = member_key(tenant_slug, event.customer.email)
    with transaction.atomic():
        members_rows = _lock_member(tenant_slug, key)
        own = {
            row.external_product_id: row
            for row in members_rows
            if row.provider == event.provider and row.source_id == event.source_id
        }
        for product_id, entitlement_key in granted:
            row = own.get(product_id)
            if (
                row is not None
                and row.ended_at is not None
                and row.granted_by_event == event.provider_event_id
            ):
                # The same event again, after a newer one ended the purchase.
                return EndedProducts()
            AccessSource.objects.update_or_create(
                tenant_slug=tenant_slug,
                provider=event.provider,
                source_id=event.source_id,
                member_key=key,
                external_product_id=product_id,
                defaults={
                    "entitlement_key": entitlement_key,
                    "is_test": event.is_test,
                    "ended_at": None,
                    "granted_by_event": event.provider_event_id,
                },
            )

        if not event.names_whole_source:
            return EndedProducts()
        named = {item.external_product_id for item in event.line_items}
        replaced = [
            row
            for product_id, row in own.items()
            if product_id not in named
            # Ended by this very event: an earlier attempt that did not reach
            # Ghost. Its revoke still has to go out.
            and (row.ended_at is None or row.ended_by_event == event.provider_event_id)
        ]
        _end(replaced, event)
        return EndedProducts(
            product_ids=frozenset(row.external_product_id for row in replaced),
            still_paid=_still_paid(event, tenant_slug, key),
        )


def end_purchase(
    event: CanonicalPaymentEvent, tenant_slug: str, named_products: Iterable[str]
) -> EndedProducts:
    if not event.source_id or not event.customer.email:
        return EndedProducts()

    key = member_key(tenant_slug, event.customer.email)
    with transaction.atomic():
        _lock_member(tenant_slug, key)
        # By the id of the purchase alone: the buyer's address may have
        # changed since, the subscription is still the same one.
        own = AccessSource.objects.filter(
            tenant_slug=tenant_slug, provider=event.provider, source_id=event.source_id
        )
        if not event.ends_whole_source:
            own = own.filter(external_product_id__in=list(named_products))
        rows = [
            row
            for row in own
            if row.ended_at is None or row.ended_by_event == event.provider_event_id
        ]
        _end(rows, event)
        return EndedProducts(
            product_ids=frozenset(row.external_product_id for row in rows),
            still_paid=_still_paid(event, tenant_slug, key),
        )


def _lock_member(tenant_slug: str, key: str) -> list[AccessSource]:
    """Two purchases of one member can end at the same moment. Without the lock
    each would still see the other one running, and the access would outlive
    both."""
    return list(
        AccessSource.objects.select_for_update()
        .filter(tenant_slug=tenant_slug, member_key=key)
        .order_by("id")
    )


def _end(rows: list[AccessSource], event: CanonicalPaymentEvent) -> None:
    AccessSource.objects.filter(
        id__in=[row.id for row in rows], ended_at__isnull=True
    ).update(ended_at=timezone.now(), ended_by_event=event.provider_event_id)


def _still_paid(event: CanonicalPaymentEvent, tenant_slug: str, key: str) -> dict[str, str]:
    """What the member's running purchases grant, each with the purchase.

    A purchase counts only while something would still tell us that it ended.
    After a provider is disconnected its endings stop arriving, and a test
    purchase is often left running for good. Neither may keep access alive
    that the reader no longer pays for.
    """
    running = AccessSource.objects.filter(
        tenant_slug=tenant_slug, member_key=key, ended_at__isnull=True
    ).order_by("id")
    if not event.is_test:
        running = running.filter(is_test=False)
    rows = list(running)
    connected = {
        provider for provider in {row.provider for row in rows} if _is_connected(tenant_slug, provider)
    }
    rows = [row for row in rows if row.provider in connected]
    if not rows:
        return {}

    # The key at the time of the purchase and the one the product's rule
    # carries today, because a rule can be renamed.
    current = {
        (rule.payment_provider, rule.external_product_id): rule.entitlement_key
        for rule in ProductMapping.objects.filter(
            tenant_slug=tenant_slug,
            is_active=True,
            action=ProductMapping.Action.GRANT,
            external_product_id__in={row.external_product_id for row in rows},
        )
    }
    still_paid: dict[str, str] = {}
    for row in rows:
        purchase = f"{row.provider} {row.source_id}"
        still_paid.setdefault(row.entitlement_key, purchase)
        renamed = current.get((row.provider, row.external_product_id))
        if renamed:
            still_paid.setdefault(renamed, purchase)
    return still_paid


def _is_connected(tenant_slug: str, provider: str) -> bool:
    # Imported here because wiring imports the resolver, which imports this.
    from payglue_backend.webhooks import wiring

    try:
        wiring.get_credential_provider().get_credentials(
            tenant_ctx=TenantContext(tenant_slug=tenant_slug), provider_key=provider
        )
    except MissingCredentialsError:
        return False
    return True
