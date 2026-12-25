# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
from dataclasses import dataclass, field
from datetime import datetime


@dataclass(frozen=True)
class TenantContext:
    tenant_slug: str
    tenant_id: int | None = None
    schema_name: str | None = None


@dataclass(frozen=True)
class CanonicalCustomer:
    email: str | None = None
    external_id: str | None = None
    name: str | None = None


@dataclass(frozen=True)
class CanonicalLineItem:
    external_product_id: str
    quantity: int
    amount_minor: int
    currency: str


@dataclass(frozen=True)
class CanonicalPaymentEvent:
    provider: str
    provider_event_id: str
    event_type: str
    occurred_at: datetime
    customer: CanonicalCustomer
    line_items: tuple[CanonicalLineItem, ...]
    status: str
    # True when the provider ran this in its sandbox or test mode. The Ghost
    # member gets a payglue-test label and no newsletter, and a publication can
    # have such members expire (PG-325).
    is_test: bool = False
    # The subscription this event belongs to, or the order when nothing renews.
    # A purchase and the ending of that same purchase must carry the same id:
    # it is what keeps one subscription from ending the access another one pays
    # for. None when the payload does not name it, never a guess. A purchase
    # stored under the wrong id could not be ended again.
    source_id: str | None = None
    # False when an ending covers only the products it names and the rest of the
    # order goes on, as with a refund for one item of a Digistore24 order.
    ends_whole_source: bool = True
    # True when a purchase event is the subscription itself and so names
    # everything it carries now. A product it carried before and no longer
    # names was swapped out, and the access that came with it ends.
    names_whole_source: bool = False


@dataclass(frozen=True)
class EntitlementInstruction:
    entitlement_key: str
    action: str
    quantity: int = 1
    metadata: dict = field(default_factory=dict)
