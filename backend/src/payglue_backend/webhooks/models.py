# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
from django.db import models


class WebhookEventRecord(models.Model):
    class Status(models.TextChoices):
        PROCESSING = "processing", "processing"
        PROCESSED = "processed", "processed"
        RELEASED = "released", "released"

    idempotency_key = models.CharField(max_length=255, unique=True)
    tenant_slug = models.CharField(max_length=64)
    provider = models.CharField(max_length=64)
    provider_event_id = models.CharField(max_length=128)
    status = models.CharField(max_length=16, choices=Status.choices)
    started_at = models.DateTimeField(auto_now_add=True)
    processed_at = models.DateTimeField(null=True, blank=True)
    released_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["tenant_slug", "provider", "provider_event_id"], name="webhooks_we_tenant__38a532_idx"),
            models.Index(fields=["status"], name="webhooks_we_status_36772e_idx"),
        ]


class WebhookInboundEvent(models.Model):
    class Status(models.TextChoices):
        RECEIVED = "received", "received"
        PROCESSING = "processing", "processing"
        PROCESSED = "processed", "processed"
        SKIPPED = "skipped", "skipped"
        FAILED = "failed", "failed"
        DEAD_LETTER = "dead_letter", "dead_letter"

    tenant_slug = models.CharField(max_length=64)
    provider = models.CharField(max_length=64)
    status = models.CharField(max_length=16, choices=Status.choices)
    attempts = models.PositiveIntegerField(default=0)
    max_attempts = models.PositiveIntegerField(default=5)
    next_attempt_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True, default="")
    # The delivery could not be verified, so nothing proves it came from the
    # provider. A retry or a replay has to check it again.
    verification_failed = models.BooleanField(default=False)
    # Set the moment the provider's signature or token has been checked and
    # accepted. Only then may a retry or a replay skip the check. Anything
    # else, including an error the check itself raised, leaves it False, so
    # the next attempt verifies again instead of trusting the first one.
    signature_verified = models.BooleanField(default=False)
    payload_raw = models.BinaryField()
    payload_snapshot = models.JSONField(null=True, blank=True)
    headers_snapshot = models.JSONField(default=dict)
    endpoint_path = models.CharField(max_length=255)
    endpoint_token_hash = models.CharField(max_length=64, blank=True, default="")
    endpoint_metadata = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    processing_started_at = models.DateTimeField(null=True, blank=True)
    processed_at = models.DateTimeField(null=True, blank=True)
    failed_at = models.DateTimeField(null=True, blank=True)
    dead_lettered_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        from django.utils import timezone

        from payglue_backend.webhooks.delivery_alerts import provider_display_name

        parts = [provider_display_name(self.provider)]
        if self.raw_event_type:
            parts.append(self.raw_event_type)
        parts.append(self.tenant_slug)
        if self.created_at:
            parts.append(timezone.localtime(self.created_at).strftime("%-d %b %H:%M"))
        return " · ".join(parts)

    @property
    def raw_event_type(self) -> str:
        """The provider's own name for the event, as far as the stored snapshot
        carries one. Gumroad sends none."""
        snapshot = self.payload_snapshot if isinstance(self.payload_snapshot, dict) else {}
        if self.provider == "kofi" and isinstance(snapshot.get("data"), str):
            import json

            try:
                data = json.loads(snapshot["data"])
            except ValueError:
                return ""
            value = data.get("type") if isinstance(data, dict) else None
            return value if isinstance(value, str) else ""
        for key in ("type", "event_type", "event"):
            value = snapshot.get(key)
            if isinstance(value, str) and value:
                return value
        return ""

    @property
    def polar_api_version(self) -> str:
        """The API version a Polar webhook endpoint is set to, as Polar writes it
        into every event body. Empty for other providers, and for events whose
        snapshot was erased."""
        if self.provider != "polar" or not isinstance(self.payload_snapshot, dict):
            return ""
        value = self.payload_snapshot.get("api_version")
        return value if isinstance(value, str) else ""

    @property
    def delivery_state(self) -> str:
        """delivered, retrying, needs_you, ... (PG-402). The one place every
        page reads it from; see webhooks/delivery_state.py."""
        from payglue_backend.webhooks.delivery_state import classify

        return classify(self)

    class Meta:
        indexes = [
            models.Index(fields=["tenant_slug", "provider", "status"], name="webhooks_we_tenant__6d43d2_idx"),
            models.Index(fields=["status", "next_attempt_at"], name="webhooks_we_status_1ba0ac_idx"),
        ]


class AccessSource(models.Model):
    """Which purchase gave a member which product.

    An ending is matched against this table, so it takes away only what no
    other running purchase of the same member still pays for. The member is
    stored as a keyed hash of the email address, never the address itself.
    """

    tenant_slug = models.CharField(max_length=64)
    provider = models.CharField(max_length=64)
    # The provider's subscription id, or the order id of a one-time purchase.
    source_id = models.CharField(max_length=255)
    member_key = models.CharField(max_length=64)
    external_product_id = models.CharField(max_length=255)
    entitlement_key = models.CharField(max_length=255)
    # Paid in the provider's sandbox or test mode. Never keeps access that a
    # real purchase paid for.
    is_test = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    # The provider events that last granted and last ended this row. A retry
    # is recognised by them, so an old purchase that is delivered late does
    # not reopen what a newer event has ended.
    granted_by_event = models.CharField(max_length=255, blank=True, default="")
    ended_by_event = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["tenant_slug", "provider", "source_id", "member_key", "external_product_id"],
                name="uniq_access_source",
            )
        ]
        indexes = [
            models.Index(fields=["tenant_slug", "member_key"], name="access_source_member_idx"),
        ]


class IntegrationConfig(models.Model):
    tenant_slug = models.CharField(max_length=64)
    provider_key = models.CharField(max_length=32)
    enabled = models.BooleanField(default=False)
    provider_type = models.CharField(max_length=64)
    metadata = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["tenant_slug", "provider_key"],
                name="webhooks_unique_integration_per_tenant",
            )
        ]


class DeliveryAlert(models.Model):
    """One row per tenant: whether purchases are reaching Ghost, and whether
    the creator has been told (PG-319, PG-326).

    The state used to live in the metadata of the tenant's Ghost connection.
    That had two holes. A tenant without a Ghost connection could never be
    alerted, and a mail that failed to send left no trace at all: the state
    was only written after a successful send, so the incident vanished and
    nothing tried again. PENDING closes the second hole. It records that a
    failure happened and the creator does not know yet, with the reason, and
    the nightly job keeps trying until the mail is out or the tenant recovers.
    """

    class State(models.TextChoices):
        HEALTHY = "healthy", "healthy"
        PENDING = "pending", "pending"
        FAILING = "failing", "failing"

    tenant_slug = models.CharField(max_length=64, unique=True)
    state = models.CharField(max_length=16, choices=State.choices, default=State.HEALTHY)
    kind = models.CharField(max_length=16, blank=True, default="")
    provider = models.CharField(max_length=64, blank=True, default="")
    failure_count = models.PositiveIntegerField(default=0)
    # The date as the mail prints it ("25 Aug 2026"), kept as text so the
    # internal notice quotes exactly what the creator was told.
    failing_since = models.CharField(max_length=32, blank=True, default="")
    first_failed_at = models.DateTimeField(null=True, blank=True)
    notified_at = models.DateTimeField(null=True, blank=True)
    escalated_at = models.DateTimeField(null=True, blank=True)
    send_attempts = models.PositiveIntegerField(default=0)
    # Why the last attempt to tell the creator did not go out. Empty once it did.
    last_send_error = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.tenant_slug}: {self.state}"


class TenantProviderCredential(models.Model):
    tenant_slug = models.CharField(max_length=64)
    provider_key = models.CharField(max_length=64)
    credentials_enc = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["tenant_slug", "provider_key"],
                name="webhooks_unique_credential_per_tenant_provider",
            )
        ]
        indexes = [
            models.Index(fields=["tenant_slug", "provider_key"], name="webhooks_te_tenant__9770a6_idx"),
        ]


class PaywallConfig(models.Model):
    id = models.CharField(max_length=32, primary_key=True)
    tenant_slug = models.CharField(max_length=64, db_index=True)
    name = models.CharField(max_length=255)
    # Persisted for the same reason as on BuyButton (0019) and PricingTier
    # (0020), which this one was missed in: without it the editor cannot restore
    # which provider the product belongs to, and the server cannot work out what
    # a purchase of it should do (PG-254).
    product_provider = models.CharField(max_length=32, blank=True, default="")
    product_id = models.CharField(max_length=255, blank=True, default="")
    product_name = models.CharField(max_length=255, blank=True, default="")
    headline = models.CharField(max_length=255, default="Premium content")
    body = models.TextField(default="Purchase access to continue reading.")
    button_text = models.CharField(max_length=128, default="Get access")
    button_url = models.URLField(max_length=512, blank=True, default="")
    button_color = models.CharField(max_length=16, default="#4f46e5")
    text_color = models.CharField(max_length=16, default="#ffffff")
    border_radius = models.CharField(max_length=8, default="md")
    width = models.CharField(max_length=8, default="auto")
    alignment = models.CharField(max_length=8, default="left")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["tenant_slug", "created_at"], name="webhooks_pw_tenant__idx"),
        ]


class BuyButton(models.Model):
    class BorderRadius(models.TextChoices):
        NONE = "none", "none"
        MD = "md", "md"
        FULL = "full", "full"

    class Width(models.TextChoices):
        AUTO = "auto", "auto"
        FULL = "full", "full"

    class Alignment(models.TextChoices):
        LEFT = "left", "left"
        CENTER = "center", "center"
        RIGHT = "right", "right"

    class LinkTarget(models.TextChoices):
        BLANK = "_blank", "_blank"
        SELF = "_self", "_self"

    id = models.CharField(max_length=32, primary_key=True)
    tenant_slug = models.CharField(max_length=64, db_index=True)
    name = models.CharField(max_length=255)
    label = models.CharField(max_length=128, default="Buy now")
    description = models.TextField(blank=True, default="")
    target_url = models.URLField(max_length=512, blank=True, default="")
    target = models.CharField(max_length=8, choices=LinkTarget.choices, default=LinkTarget.BLANK)
    bg_color = models.CharField(max_length=16, default="#4f46e5")
    text_color = models.CharField(max_length=16, default="#ffffff")
    border_radius = models.CharField(max_length=8, choices=BorderRadius.choices, default=BorderRadius.MD)
    width = models.CharField(max_length=8, choices=Width.choices, default=Width.AUTO)
    alignment = models.CharField(max_length=8, choices=Alignment.choices, default=Alignment.LEFT)
    # Which provider product this button is linked to, persisted so the editor
    # restores "Link to a product" directly instead of guessing by matching
    # target_url against live product lists -- that guess raced product
    # loading and failed outright for Ko-fi/Gumroad on every re-edit.
    product_provider = models.CharField(max_length=32, blank=True, default="")
    product_id = models.CharField(max_length=255, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["tenant_slug", "created_at"], name="webhooks_bb_tenant__idx"),
        ]


class PricingTable(models.Model):
    class Template(models.TextChoices):
        CLASSIC = "classic", "classic"
        MINIMAL = "minimal", "minimal"
        BOLD = "bold", "bold"

    id = models.CharField(max_length=32, primary_key=True)
    tenant_slug = models.CharField(max_length=64, db_index=True)
    name = models.CharField(max_length=255)
    template = models.CharField(max_length=16, choices=Template.choices, default=Template.CLASSIC)
    show_toggle = models.BooleanField(default=False)
    accent_color = models.CharField(max_length=7, default="#4f46e5")
    currency = models.CharField(max_length=3, default="EUR")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["tenant_slug", "created_at"], name="webhooks_prt_tenant__idx"),
        ]


class PricingTier(models.Model):
    class CtaType(models.TextChoices):
        CUSTOM_URL = "custom_url", "custom_url"
        FREE_SIGNUP = "free_signup", "free_signup"
        ONE_TIME = "one_time", "one_time"
        SUBSCRIPTION = "subscription", "subscription"

    id = models.CharField(max_length=32, primary_key=True)
    table = models.ForeignKey(PricingTable, on_delete=models.CASCADE, related_name="tiers")
    position = models.IntegerField(default=0)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    price_monthly = models.CharField(max_length=64, blank=True, default="")
    price_yearly = models.CharField(max_length=64, blank=True, default="")
    trial_days = models.IntegerField(null=True, blank=True)
    highlight = models.BooleanField(default=False)
    ribbon_text = models.CharField(max_length=10, blank=True, default="")
    cta_type = models.CharField(max_length=16, choices=CtaType.choices, default=CtaType.CUSTOM_URL)
    cta_label = models.CharField(max_length=128, default="Get started")
    cta_url = models.CharField(max_length=512, blank=True, default="")
    features = models.JSONField(default=list)
    # Which provider product this tier is linked to, persisted so the editor
    # restores "Link to a product" directly instead of guessing by matching
    # cta_url against live product lists -- same fix as BuyButton (527d75d),
    # needed here too since that guess never worked for Ko-fi.
    product_provider = models.CharField(max_length=32, blank=True, default="")
    product_id = models.CharField(max_length=255, blank=True, default="")
    # PG-322: with the monthly/yearly toggle a tier sells two products, one per
    # period, and the button has to follow the toggle. Same provider as
    # product_id. Empty when the table has no toggle or the tier is not a
    # subscription; the embed then falls back to product_id and cta_url.
    product_id_yearly = models.CharField(max_length=255, blank=True, default="")
    cta_url_yearly = models.CharField(max_length=512, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["position"]


class ProductMapping(models.Model):
    class Action(models.TextChoices):
        GRANT = "grant", "grant"
        REVOKE = "revoke", "revoke"

    tenant_slug = models.CharField(max_length=64)
    payment_provider = models.CharField(max_length=64)
    event_type = models.CharField(max_length=128)
    external_product_id = models.CharField(max_length=128)
    entitlement_key = models.CharField(max_length=128)
    # PG-369: what the key was before migration 0026 renamed it to name the
    # product. Members who bought before carry it as their product label, so an
    # ending treats that label as this product's as well. Empty for every rule
    # that was not renamed.
    legacy_entitlement_key = models.CharField(max_length=128, blank=True, default="")
    action = models.CharField(max_length=32, choices=Action.choices)
    quantity = models.PositiveIntegerField(default=1)
    is_active = models.BooleanField(default=True)
    metadata = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            # One row per product, and therefore one outcome per purchase.
            #
            # A payment webhook carries a product, never a widget: `resolver.py`
            # can only ever filter on `external_product_id`. So "what happens
            # when somebody buys this" is a property of the product, and two
            # answers to it are not something the runtime could honour even if
            # somebody configured them.
            #
            # `entitlement_key` used to be in here, and that is exactly what let
            # two answers exist. A buy button wrote `button`, a paywall wrote
            # `paywall`, a pricing tier wrote `product-<id>`, so the same product
            # could hold three rows with three different sets of Ghost settings,
            # and a purchase applied all of them in id order (PG-254). Nobody saw
            # it, because access comes from `payglue-active` and was granted
            # either way; what silently differed was the newsletter flag, the
            # email types and the labels.
            #
            # The key stays on the model, it is just no longer part of the
            # identity. It is the readable name of what gets granted, and it
            # reaches Ghost as `product:<key>`. Deriving it from the product id
            # was considered and rejected: the keys in use are words like `pro`
            # and `founding_member`, and a derived one would turn that label into
            # `product:polar-a3f9c1...` for every future grant while the labels
            # already written to members kept the old form.
            #
            # `event_type` stays in: one product legitimately holds a grant on
            # `order.paid` and a revoke on `subscription.canceled`.
            models.UniqueConstraint(
                fields=[
                    "tenant_slug",
                    "payment_provider",
                    "event_type",
                    "external_product_id",
                    "action",
                ],
                name="webhooks_unique_product_mapping_rule",
            )
        ]
        indexes = [
            models.Index(fields=["tenant_slug", "payment_provider", "event_type", "is_active"], name="webhooks_pr_tenant__c747b0_idx"),
            models.Index(fields=["tenant_slug", "external_product_id", "is_active"], name="webhooks_pr_tenant__3cff07_idx"),
        ]
