# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
from django.urls import path, re_path

from payglue_backend.authn.views import (
    AuthSessionView,
    StepUpRequestView,
    StepUpVerifyView,
    DeleteAccountView,
)
from payglue_backend.authn.local_views import (
    LocalAuthStatusView,
    LocalBootstrapView,
    LocalPasswordChangeView,
    LocalPasswordResetConfirmView,
    LocalPasswordResetRequestView,
    LocalTokenView,
)
from payglue_backend.http.health import (
    CacheHealthView,
    DatabaseHealthView,
    OverallHealthView,
    WorkerHealthView,
)
from payglue_backend.tenants.views import (
    CreemProductsView,
    DodoProductsView,
    Digistore24ProductsView,
    PatreonProductsView,
    GumroadProductsView,
    PaddleProductsView,
    PayPalProductsView,
    PolarProductsView,
    OwnershipTransferActionView,
    OwnershipTransferView,
    TeamCollectionView,
    TeamMembershipDetailView,
    TenantCollectionView,
    TenantDetailView,
    TenantSlugCheckView,
)
from payglue_backend.webhooks.views import (
    BuyButtonDetailView,
    BuyButtonListView,
    BuyButtonPublicView,
    ButtonJsView,

    PaywallCheckView,
    PaywallConfigDetailView,
    PaywallConfigListView,
    PaywallConfigPublicView,
    PaywallJsView,
    PricingTableDetailView,
    PricingTableJsView,
    PricingTableListView,
    PricingTablePublicView,
    TenantAuditEventListView,
    TenantDeliveryHealthView,
    TenantEventListView,
    TenantEventReplayView,
    CheckHeaderScriptView,
    TenantGhostStripeStatusView,
    TenantIntegrationConfigView,
    TenantIntegrationCredentialsView,
    TenantIntegrationHealthView,
    TenantMappingTestView,
    TenantProductMappingView,
    WebhookIngestView,
)

from payglue_backend.installation.views import (
    InstallationView,
    LicenceCheckoutView,
    LicenceClaimView,
    LicencePortalView,
    LicenceView,
    ReleasesView,
    SystemView,
    TestMailView,
)


urlpatterns = [
    path("health", OverallHealthView.as_view(), name="health-overall"),
    path("health/db", DatabaseHealthView.as_view(), name="health-database"),
    path("health/cache", CacheHealthView.as_view(), name="health-cache"),
    path("health/worker", WorkerHealthView.as_view(), name="health-worker"),
    path("api/v1/auth/session", AuthSessionView.as_view(), name="auth-session"),
    path("api/v1/auth/account", DeleteAccountView.as_view(), name="auth-account-delete"),
    path("api/v1/auth/step-up/request", StepUpRequestView.as_view(), name="auth-step-up-request"),
    path("api/v1/auth/step-up/verify", StepUpVerifyView.as_view(), name="auth-step-up-verify"),
    path("api/v1/auth/local/status", LocalAuthStatusView.as_view(), name="auth-local-status"),
    path("api/v1/auth/local/token", LocalTokenView.as_view(), name="auth-local-token"),
    path("api/v1/auth/local/bootstrap", LocalBootstrapView.as_view(), name="auth-local-bootstrap"),
    path("api/v1/auth/local/password", LocalPasswordChangeView.as_view(), name="auth-local-password"),
    path(
        "api/v1/auth/local/password/reset",
        LocalPasswordResetRequestView.as_view(),
        name="auth-local-password-reset",
    ),
    path(
        "api/v1/auth/local/password/reset/confirm",
        LocalPasswordResetConfirmView.as_view(),
        name="auth-local-password-reset-confirm",
    ),
    path("api/v1/installation", InstallationView.as_view(), name="installation"),
    path("api/v1/installation/releases", ReleasesView.as_view(), name="installation-releases"),
    path("api/v1/installation/system", SystemView.as_view(), name="installation-system"),
    path(
        "api/v1/installation/system/test-mail",
        TestMailView.as_view(),
        name="installation-test-mail",
    ),
    path("api/v1/installation/licence", LicenceView.as_view(), name="installation-licence"),
    path(
        "api/v1/installation/licence/checkout",
        LicenceCheckoutView.as_view(),
        name="installation-licence-checkout",
    ),
    path(
        "api/v1/installation/licence/claim",
        LicenceClaimView.as_view(),
        name="installation-licence-claim",
    ),
    path(
        "api/v1/installation/licence/portal",
        LicencePortalView.as_view(),
        name="installation-licence-portal",
    ),
    path("api/v1/tenants", TenantCollectionView.as_view(), name="tenant-collection"),
    path("api/v1/tenants/slug-check", TenantSlugCheckView.as_view(), name="tenant-slug-check"),
    re_path(
        r"^api/v1/tenants/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/?$",
        TenantDetailView.as_view(),
        name="tenant-detail",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/integrations/(?P<provider_key>[a-z0-9_-]+)/?$",
        TenantIntegrationConfigView.as_view(),
        name="tenant-integration-config",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/integrations/(?P<provider_key>[a-z0-9_-]+)/health/?$",
        TenantIntegrationHealthView.as_view(),
        name="tenant-integration-health",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/team/?$",
        TeamCollectionView.as_view(),
        name="tenant-team-collection",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/team/ownership-transfer/?$",
        OwnershipTransferView.as_view(),
        name="tenant-ownership-transfer",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/team/ownership-transfer/action/?$",
        OwnershipTransferActionView.as_view(),
        name="tenant-ownership-transfer-action",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/team/(?P<membership_id>\d+)/?$",
        TeamMembershipDetailView.as_view(),
        name="tenant-team-membership-detail",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/billing/polar-products/?$",
        PolarProductsView.as_view(),
        name="tenant-billing-polar-products",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/billing/paypal-products/?$",
        PayPalProductsView.as_view(),
        name="tenant-billing-paypal-products",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/billing/gumroad-products/?$",
        GumroadProductsView.as_view(),
        name="tenant-billing-gumroad-products",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/billing/paddle-products/?$",
        PaddleProductsView.as_view(),
        name="tenant-billing-paddle-products",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/billing/creem-products/?$",
        CreemProductsView.as_view(),
        name="tenant-billing-creem-products",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/billing/dodo-products/?$",
        DodoProductsView.as_view(),
        name="tenant-billing-dodo-products",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/billing/digistore24-products/?$",
        Digistore24ProductsView.as_view(),
        name="tenant-billing-digistore24-products",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/billing/patreon-products/?$",
        PatreonProductsView.as_view(),
        name="tenant-billing-patreon-products",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/integrations/(?P<provider_key>[a-z0-9_-]+)/credentials/?$",
        TenantIntegrationCredentialsView.as_view(),
        name="tenant-integration-credentials",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/mappings/?$",
        TenantProductMappingView.as_view(),
        name="tenant-product-mappings",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/mappings/(?P<mapping_id>\d+)/test/?$",
        TenantMappingTestView.as_view(),
        name="tenant-mapping-test",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/events/?$",
        TenantEventListView.as_view(),
        name="tenant-events",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/events/health/?$",
        TenantDeliveryHealthView.as_view(),
        name="tenant-delivery-health",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/events/audit/?$",
        TenantAuditEventListView.as_view(),
        name="tenant-audit-events",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/events/(?P<event_id>\d+)/replay/?$",
        TenantEventReplayView.as_view(),
        name="tenant-event-replay",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/webhooks/(?P<payment_provider>[a-z0-9_-]+)/(?P<endpoint_token>[A-Za-z0-9_-]+)/$",
        WebhookIngestView.as_view(),
        name="webhook-ingest",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/integrations/cms/ghost-stripe-status/?$",
        TenantGhostStripeStatusView.as_view(),
        name="tenant-ghost-stripe-status",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/installation/check-script/?$",
        CheckHeaderScriptView.as_view(),
        name="check-header-script",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/paywall/check/?$",
        PaywallCheckView.as_view(),
        name="paywall-check",
    ),
    path("paywall.js", PaywallJsView.as_view(), name="paywall-js"),
    path("button.js", ButtonJsView.as_view(), name="button-js"),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/buttons/?$",
        BuyButtonListView.as_view(),
        name="buy-button-list",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/buttons/(?P<button_id>[A-Za-z0-9_-]+)/?$",
        BuyButtonDetailView.as_view(),
        name="buy-button-detail",
    ),
    re_path(
        r"^api/v1/buttons/(?P<button_id>[A-Za-z0-9_-]+)/?$",
        BuyButtonPublicView.as_view(),
        name="buy-button-public",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/paywalls/?$",
        PaywallConfigListView.as_view(),
        name="paywall-config-list",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/paywalls/(?P<config_id>[A-Za-z0-9_-]+)/?$",
        PaywallConfigDetailView.as_view(),
        name="paywall-config-detail",
    ),
    re_path(
        r"^api/v1/paywalls/(?P<config_id>[A-Za-z0-9_-]+)/?$",
        PaywallConfigPublicView.as_view(),
        name="paywall-config-public",
    ),
    path("pricing-table.js", PricingTableJsView.as_view(), name="pricing-table-js"),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/pricing-tables/?$",
        PricingTableListView.as_view(),
        name="pricing-table-list",
    ),
    re_path(
        r"^t/(?P<tenant_slug>[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)/api/v1/pricing-tables/(?P<table_id>[A-Za-z0-9_-]+)/?$",
        PricingTableDetailView.as_view(),
        name="pricing-table-detail",
    ),
    re_path(
        r"^api/v1/pricing-tables/(?P<table_id>[A-Za-z0-9_-]+)/public/?$",
        PricingTablePublicView.as_view(),
        name="pricing-table-public",
    ),
]
