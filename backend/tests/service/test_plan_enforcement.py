# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The number of publications is the only limit an installation has."""
import pytest
from django.test import Client

from payglue_backend.tenants.models import Tenant, TenantMembership, UserProfile
from payglue_backend.tenants.plan_limits import FREE_PUBLICATION_LIMIT
from payglue_backend.webhooks.models import BuyButton, PaywallConfig

pytestmark = pytest.mark.django_db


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


def _create(slug: str, headers: dict[str, str]):
    return Client().post(
        "/api/v1/tenants", data={"slug": slug}, content_type="application/json", **headers
    )


def test_publications_are_counted_across_the_installation(monkeypatch: pytest.MonkeyPatch) -> None:
    headers = _headers(monkeypatch, _person("first"))
    for number in range(FREE_PUBLICATION_LIMIT):
        assert _create(f"paper-{number}", headers).status_code == 201

    refused = _create("one-too-many", _headers(monkeypatch, _person("second")))

    assert refused.status_code == 402
    assert refused.json()["upgrade_required"] is True
    assert Tenant.objects.count() == FREE_PUBLICATION_LIMIT


def test_deleting_one_makes_room_again(monkeypatch: pytest.MonkeyPatch) -> None:
    headers = _headers(monkeypatch, _person("first"))
    for number in range(FREE_PUBLICATION_LIMIT):
        _create(f"paper-{number}", headers)

    assert Client().delete("/api/v1/tenants/paper-0", **headers).status_code == 204
    assert _create("the-next-one", headers).status_code == 201


def test_an_installation_over_the_limit_keeps_working(monkeypatch: pytest.MonkeyPatch) -> None:
    """Whoever upgrades with more publications than allowed loses none of them."""
    owner = _person("owner")
    for number in range(FREE_PUBLICATION_LIMIT + 2):
        tenant = Tenant.objects.create(slug=f"paper-{number}", schema_name=f"paper_{number}")
        TenantMembership.objects.create(
            tenant=tenant, user_profile=owner, role=TenantMembership.Role.OWNER
        )
    headers = _headers(monkeypatch, owner)

    listed = Client().get("/api/v1/tenants", **headers).json()
    assert len(listed) == FREE_PUBLICATION_LIMIT + 2

    saved = Client().post(
        f"/t/paper-{FREE_PUBLICATION_LIMIT + 1}/api/v1/paywalls",
        data={"name": "Paywall"},
        content_type="application/json",
        **headers,
    )
    assert saved.status_code == 201


def test_nothing_inside_a_publication_is_limited(monkeypatch: pytest.MonkeyPatch) -> None:
    headers = _headers(monkeypatch, _person("owner"))
    _create("paper", headers)

    for number in range(12):
        for path in ("paywalls", "buttons"):
            response = Client().post(
                f"/t/paper/api/v1/{path}",
                data={"name": f"Number {number}"},
                content_type="application/json",
                **headers,
            )
            assert response.status_code == 201, response.content

    assert PaywallConfig.objects.count() == BuyButton.objects.count() == 12
