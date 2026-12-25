"""Deleting a publication removes everything stored for it.

Connections, credentials, mappings and events hang on the publication by its
slug, not by a foreign key, so the database does not remove them on its own.
Whatever stays behind belongs to the next person who takes the free slug.
"""
import pytest
from django.apps import apps
from django.test import Client

from payglue_backend.tenants.cascade_delete import TENANT_SLUG_CONTENT_MODELS, WEBHOOK_LOG_MODELS
from payglue_backend.tenants.models import BillingAccount, Plan, Tenant, TenantMembership, UserProfile
from payglue_backend.webhooks.models import (
    AccessSource,
    DeliveryAlert,
    IntegrationConfig,
    PaywallConfig,
    ProductMapping,
    TenantProviderCredential,
    WebhookInboundEvent,
)

pytestmark = pytest.mark.django_db

SLUG_MODELS = (
    AccessSource,
    DeliveryAlert,
    IntegrationConfig,
    PaywallConfig,
    ProductMapping,
    TenantProviderCredential,
    WebhookInboundEvent,
)


class _Claims:
    def __init__(self, profile: UserProfile) -> None:
        self.firebase_uid = profile.firebase_uid
        self.email = profile.email


def _headers(monkeypatch: pytest.MonkeyPatch, profile: UserProfile) -> dict[str, str]:
    class _Verifier:
        def verify(self, token: str) -> _Claims:
            del token
            return _Claims(profile)

    monkeypatch.setattr(
        "payglue_backend.authn.authentication.get_auth_token_verifier", lambda: _Verifier()
    )
    return {"HTTP_AUTHORIZATION": "Bearer stub.header.signature"}


def _person(name: str) -> UserProfile:
    return UserProfile.objects.create(firebase_uid=f"uid-{name}", email=f"{name}@example.com")


def _publication(owner: UserProfile, slug: str) -> Tenant:
    account, _ = BillingAccount.objects.get_or_create(
        owner=owner, defaults={"plan": Plan.objects.get(key="founding")}
    )
    tenant = Tenant.objects.create(
        slug=slug, schema_name=slug.replace("-", "_"), billing_account=account
    )
    TenantMembership.objects.create(
        tenant=tenant, user_profile=owner, role=TenantMembership.Role.OWNER
    )
    return tenant


def _fill(slug: str) -> None:
    IntegrationConfig.objects.create(
        tenant_slug=slug, provider_key="cms", provider_type="ghost", enabled=True
    )
    TenantProviderCredential.objects.create(
        tenant_slug=slug, provider_key="cms", credentials_enc="encrypted"
    )
    ProductMapping.objects.create(
        tenant_slug=slug,
        payment_provider="polar",
        external_product_id="prod_1",
        entitlement_key="gold",
        action="grant",
    )
    PaywallConfig.objects.create(id=f"pw-{slug}"[:32], tenant_slug=slug, name="Paywall")
    WebhookInboundEvent.objects.create(tenant_slug=slug, provider="polar", payload_raw=b"{}")
    DeliveryAlert.objects.create(tenant_slug=slug)
    AccessSource.objects.create(tenant_slug=slug, provider="polar")


def _left(slug: str) -> dict[str, int]:
    counts = {m.__name__: m.objects.filter(tenant_slug=slug).count() for m in SLUG_MODELS}
    return {name: count for name, count in counts.items() if count}


def test_deleting_a_publication_removes_everything_stored_for_it(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    owner = _person("owner")
    _publication(owner, "first-paper")
    _publication(owner, "second-paper")
    _fill("first-paper")
    _fill("second-paper")

    response = Client().delete("/api/v1/tenants/first-paper", **_headers(monkeypatch, owner))

    assert response.status_code == 204
    assert _left("first-paper") == {}
    assert len(_left("second-paper")) == len(SLUG_MODELS)


def test_the_next_owner_of_a_slug_starts_empty(monkeypatch: pytest.MonkeyPatch) -> None:
    owner = _person("owner")
    _publication(owner, "first-paper")
    _fill("first-paper")
    Client().delete("/api/v1/tenants/first-paper", **_headers(monkeypatch, owner))

    stranger = _person("stranger")
    created = Client().post(
        "/api/v1/tenants",
        data={"slug": "first-paper"},
        content_type="application/json",
        **_headers(monkeypatch, stranger),
    )

    assert created.status_code == 201
    assert _left("first-paper") == {}


def test_leftovers_under_a_free_slug_do_not_reach_the_new_publication(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Publications deleted before this was fixed left their rows behind.
    _fill("first-paper")

    created = Client().post(
        "/api/v1/tenants",
        data={"slug": "first-paper"},
        content_type="application/json",
        **_headers(monkeypatch, _person("stranger")),
    )

    assert created.status_code == 201
    assert _left("first-paper") == {}


def test_a_rejected_creation_leaves_the_existing_publication_alone(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    owner = _person("owner")
    _publication(owner, "first-paper")
    _fill("first-paper")

    response = Client().post(
        "/api/v1/tenants",
        data={"slug": "first-paper"},
        content_type="application/json",
        **_headers(monkeypatch, _person("stranger")),
    )

    assert response.status_code == 400
    assert len(_left("first-paper")) == len(SLUG_MODELS)


def test_renaming_takes_everything_along(monkeypatch: pytest.MonkeyPatch) -> None:
    owner = _person("owner")
    _publication(owner, "first-paper")
    _fill("first-paper")

    response = Client().patch(
        "/api/v1/tenants/first-paper",
        data={"slug": "new-paper"},
        content_type="application/json",
        **_headers(monkeypatch, owner),
    )

    assert response.status_code == 200
    assert _left("first-paper") == {}
    assert len(_left("new-paper")) == len(SLUG_MODELS)


def test_renaming_to_a_free_slug_does_not_pick_up_leftovers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    owner = _person("owner")
    _publication(owner, "first-paper")
    _fill("new-paper")

    response = Client().patch(
        "/api/v1/tenants/first-paper",
        data={"slug": "new-paper"},
        content_type="application/json",
        **_headers(monkeypatch, owner),
    )

    assert response.status_code == 200
    assert _left("new-paper") == {}


def test_every_model_with_a_tenant_slug_is_covered() -> None:
    """A new table keyed by slug has to be added to the deletion list."""
    keyed_by_slug = {
        model
        for model in apps.get_models()
        if any(field.name == "tenant_slug" for field in model._meta.get_fields())
    }
    covered = {model for _label, model, _display in TENANT_SLUG_CONTENT_MODELS}
    covered |= {model for _label, model in WEBHOOK_LOG_MODELS}

    assert keyed_by_slug - covered == set()
