# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The licence of the installation and what it may never do."""
from datetime import timedelta

import pytest
from django.core.cache import cache
from django.test import Client
from django.utils import timezone

from payglue_backend.installation import licence
from payglue_backend.installation.models import Installation
from payglue_backend.tenants.models import Tenant, TenantMembership, UserProfile

pytestmark = pytest.mark.django_db

KEY = "ABCDE-FGHIJ-KLMNO-PQRST-UVWXY"
OTHER_KEY = "ZZZZZ-FGHIJ-KLMNO-PQRST-UVWX2"


class Service:
    """Stands in for the licence service and writes down what it was asked."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, dict]] = []
        self.answers: dict[str, object] = {}

    def __call__(self, path: str, body: dict) -> dict:
        self.calls.append((path, body))
        answer = self.answers.get(path, {})
        if isinstance(answer, Exception):
            raise answer
        return answer

    def asked(self, path: str) -> list[dict]:
        return [body for called, body in self.calls if called == path]


@pytest.fixture
def service(monkeypatch, settings) -> Service:
    cache.clear()
    settings.INSTALLATION_MODE = "server"
    settings.PUBLIC_APP_BASE_URL = "https://pay.example.com"
    stand_in = Service()
    stand_in.answers["activate"] = _grant()
    monkeypatch.setattr(licence, "_ask", stand_in)
    return stand_in


def _grant(plan: str = "growth", key: str = KEY, days: int = 30) -> dict:
    return {
        "key": key,
        "instance_id": f"inst-{key[:5]}",
        "plan": plan,
        "billing": "monthly",
        "expires_at": (timezone.now() + timedelta(days=days)).isoformat(),
    }


@pytest.fixture
def sign_in(monkeypatch):
    def _sign_in(profile: UserProfile) -> dict[str, str]:
        class _Verifier:
            def verify(self, token: str):
                del token
                return profile

        monkeypatch.setattr(
            "payglue_backend.authn.authentication.get_auth_token_verifier", lambda: _Verifier()
        )
        return {"HTTP_AUTHORIZATION": "Bearer stub.header.signature"}

    return _sign_in


@pytest.fixture
def admin(sign_in) -> dict[str, str]:
    return sign_in(
        UserProfile.objects.create(firebase_uid="first", email="first@example.com", is_first_account=True)
    )


def _publications(number: int) -> None:
    for n in range(number):
        Tenant.objects.create(slug=f"paper-{n}", schema_name=f"paper_{n}")


def _add(slug: str, headers: dict):
    return Client().post("/api/v1/tenants", {"slug": slug}, content_type="application/json", **headers)


def _get(headers: dict) -> dict:
    return Client().get("/api/v1/installation", **headers).json()


def _post(path: str, body: dict, headers: dict):
    return Client().post(
        f"/api/v1/installation/licence{path}", body, content_type="application/json", **headers
    )


def _past_its_end(days: float) -> None:
    Installation.objects.update(
        licence_expires_at=timezone.now() - timedelta(days=days), licence_checked_at=None
    )


def test_the_free_plan_never_contacts_the_licence_service(service, admin) -> None:
    assert _add("paper", admin).status_code == 201
    refused = _add("one-too-many", admin)
    assert refused.status_code == 402
    assert "can run 1 publication." in refused.content.decode()
    state = _get(admin)

    assert state["publications"] == {"used": 1, "limit": 1, "free": 1}
    assert state["licence"] is None
    assert service.calls == []


def test_a_key_makes_room_for_more(service, admin) -> None:
    _publications(1)

    state = _post("", {"key": f" {KEY.lower()} "}, admin).json()

    assert state["publications"]["limit"] == 5
    assert state["licence"]["active"] is True
    assert service.asked("activate")[0]["key"] == KEY
    service.answers["validate"] = {"status": "active", "expires_at": _grant()["expires_at"]}
    assert _add("the-second", admin).status_code == 201


def test_agency_has_no_limit(service, admin) -> None:
    service.answers["activate"] = _grant("agency")
    service.answers["validate"] = {"status": "active", "expires_at": _grant()["expires_at"]}
    _publications(25)
    _post("", {"key": KEY}, admin)

    assert _get(admin)["publications"]["limit"] is None
    assert _add("the-next", admin).status_code == 201


def test_the_key_is_stored_encrypted_and_never_sent_back(service, admin) -> None:
    answer = _post("", {"key": KEY}, admin)

    assert KEY not in Installation.load().licence_key_enc
    assert KEY not in answer.content.decode()
    assert answer.json()["licence"]["key_end"] == KEY[-5:]


def test_only_the_administrator_changes_the_licence(service, sign_in) -> None:
    UserProfile.objects.create(firebase_uid="first", email="first@example.com", is_first_account=True)
    owner = UserProfile.objects.create(firebase_uid="second", email="second@example.com")
    _publications(1)
    TenantMembership.objects.create(
        tenant=Tenant.objects.get(), user_profile=owner, role=TenantMembership.Role.OWNER
    )
    headers = sign_in(owner)

    assert _get(headers)["can_manage"] is False
    for path, body in (("", {"key": KEY}), ("/checkout", {"plan": "growth", "billing": "monthly"}),
                       ("/claim", {"checkout_id": "ch_1234"}), ("/portal", {})):
        assert _post(path, body, headers).status_code == 403, path
    assert Client().delete("/api/v1/installation/licence", **headers).status_code == 403
    assert Client().patch(
        "/api/v1/installation", {"update_check": False}, content_type="application/json", **headers
    ).status_code == 403
    assert service.calls == []


def test_without_a_first_account_an_owner_is_the_administrator(service, sign_in) -> None:
    """Installations from before 2.0 have nobody marked as the first account."""
    person = UserProfile.objects.create(firebase_uid="old", email="old@example.com")
    headers = sign_in(person)
    assert _get(headers)["can_manage"] is False

    _publications(1)
    TenantMembership.objects.create(
        tenant=Tenant.objects.get(), user_profile=person, role=TenantMembership.Role.OWNER
    )
    assert _get(headers)["can_manage"] is True


def test_nobody_reads_it_without_signing_in(service) -> None:
    assert Client().get("/api/v1/installation").status_code in (401, 403)
    assert Client().get("/api/v1/installation/releases").status_code in (401, 403)


def test_a_local_installation_gets_no_offer(service, admin, settings) -> None:
    settings.INSTALLATION_MODE = ""
    settings.PUBLIC_APP_BASE_URL = "http://localhost:5173"

    assert _get(admin)["local"] is True
    assert _post("/checkout", {"plan": "growth", "billing": "monthly"}, admin).status_code == 400
    assert _post("", {"key": KEY}, admin).status_code == 400
    assert service.calls == []


def test_the_checkout_leads_back_to_the_configured_address(service, admin) -> None:
    service.answers["checkout"] = {"url": "https://checkout.example.com/1"}

    answer = _post("/checkout", {"plan": "agency", "billing": "yearly", "return_url": "https://evil.example"}, admin)

    assert answer.json() == {"url": "https://checkout.example.com/1"}
    asked = service.asked("checkout")[0]
    assert asked["return_url"] == "https://pay.example.com/editions"
    assert asked["installation"] == Installation.load().installation_id
    assert _post("/checkout", {"plan": "free", "billing": "yearly"}, admin).status_code == 400


def test_a_purchase_is_fetched_once_it_is_paid(service, admin) -> None:
    service.answers["claim"] = {"pending": True}
    assert _post("/claim", {"checkout_id": "ch_1234"}, admin).status_code == 202
    assert _get(admin)["licence"] is None

    service.answers["claim"] = _grant("agency")
    assert _post("/claim", {"checkout_id": "ch_1234"}, admin).json()["licence"]["plan"] == "agency"
    # Reloading the page after the purchase does not ask again.
    assert _post("/claim", {"checkout_id": "ch_1234"}, admin).status_code == 200
    assert len(service.asked("claim")) == 2


def test_a_new_key_frees_the_old_one(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    service.answers["activate"] = _grant("agency", OTHER_KEY)

    assert _post("", {"key": OTHER_KEY}, admin).json()["licence"]["plan"] == "agency"
    assert service.asked("deactivate") == [{"key": KEY, "instance_id": "inst-ABCDE"}]


def test_a_key_in_use_elsewhere_moves_only_when_asked_to(service, admin) -> None:
    service.answers["activate"] = licence.LicenceError("in_use")
    refused = _post("", {"key": KEY}, admin)
    assert refused.status_code == 409
    assert refused.json()["code"] == "in_use"
    assert "move" not in service.asked("activate")[0]

    service.answers["activate"] = _grant()
    answer = _post("", {"key": KEY, "move": True, "email": " buyer@example.com "}, admin)
    assert answer.status_code == 200
    assert service.asked("activate")[1]["move"] is True
    assert service.asked("activate")[1]["email"] == "buyer@example.com"


@pytest.mark.parametrize("email", [None, "", "buyer", "a b@example.com"])
def test_a_key_does_not_move_without_the_address_of_the_buyer(service, admin, email) -> None:
    refused = _post("", {"key": KEY, "move": True, "email": email}, admin)
    assert (refused.status_code, refused.json()["code"]) == (400, "wrong_email")
    assert service.asked("activate") == []


def test_a_wrong_address_moves_nothing(service, admin) -> None:
    service.answers["activate"] = licence.LicenceError("wrong_email")
    refused = _post("", {"key": KEY, "move": True, "email": "other@example.com"}, admin)
    assert (refused.status_code, refused.json()["code"]) == (400, "wrong_email")
    assert Installation.load().licence_key_enc == ""


def test_nothing_is_asked_before_the_end_date(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    _get(admin)
    assert service.asked("validate") == []


def test_a_renewed_licence_takes_the_new_date(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    _past_its_end(0.1)
    new_end = timezone.now() + timedelta(days=30)
    service.answers["validate"] = {"status": "active", "expires_at": new_end.isoformat()}

    assert _get(admin)["licence"]["active"] is True
    assert Installation.load().licence_expires_at == new_end
    assert service.asked("validate") == [{"key": KEY, "instance_id": "inst-ABCDE"}]


@pytest.mark.parametrize("reason", ["expired", "disabled", "released"])
def test_an_ended_licence_switches_nothing_off(service, admin, reason) -> None:
    _post("", {"key": KEY}, admin)
    _publications(5)
    _past_its_end(0.1)
    service.answers["validate"] = {"status": reason, "expires_at": None}

    state = _get(admin)

    assert state["licence"]["active"] is False
    assert state["licence"]["reason"] == reason
    assert Tenant.objects.filter(status=Tenant.Status.ACTIVE).count() == 5
    assert _add("one-more", admin).status_code == 402


def test_an_unreachable_service_does_not_end_a_licence(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    _publications(4)
    service.answers["validate"] = licence.LicenceServiceUnavailable()

    _past_its_end(29)
    assert _get(admin)["licence"]["active"] is True
    assert _add("still-works", admin).status_code == 201

    _past_its_end(31)
    assert _get(admin)["licence"] | {"expires_at": None} == {
        "active": False, "reason": "expired", "plan": "growth", "billing": "monthly",
        "expires_at": None, "key_end": KEY[-5:],
    }


def test_the_service_is_not_asked_on_every_page(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    _past_its_end(0.1)
    service.answers["validate"] = licence.LicenceServiceUnavailable()
    for _ in range(3):
        _get(admin)
    assert len(service.asked("validate")) == 1


def test_removing_the_key_frees_it(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    state = Client().delete("/api/v1/installation/licence", **admin).json()

    assert state["licence"] is None
    assert state["publications"]["limit"] == 1
    assert Installation.load().licence_key_enc == ""
    assert service.asked("deactivate") == [{"key": KEY, "instance_id": "inst-ABCDE"}]


def test_a_key_that_could_not_be_freed_stays(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    service.answers["deactivate"] = licence.LicenceServiceUnavailable()

    assert Client().delete("/api/v1/installation/licence", **admin).status_code == 502
    assert _get(admin)["licence"]["active"] is True


def test_billing_opens_the_sign_in_for_a_key_entered_by_hand(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    assert _post("/portal", {}, admin).json() == {"url": "https://creem.io/portal/login"}
    assert service.asked("portal") == []


def test_another_edition_keeps_the_key(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    _publications(5)
    assert _add("one-more", admin).status_code == 402
    Installation.objects.update(licence_checked_at=timezone.now() - timedelta(minutes=1))

    service.answers["validate"] = _grant("agency") | {"status": "active", "billing": "yearly"}
    state = Client().get("/api/v1/installation?check=1", **admin).json()

    assert (state["licence"]["plan"], state["licence"]["billing"]) == ("agency", "yearly")
    assert state["publications"]["limit"] is None
    assert state["licence"]["key_end"] == KEY[-5:]
    assert _add("one-more", admin).status_code == 201


def test_looking_twice_asks_once(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    Installation.objects.update(licence_checked_at=timezone.now() - timedelta(minutes=1))
    service.answers["validate"] = _grant() | {"status": "active"}
    for _ in range(3):
        Client().get("/api/v1/installation?check=1", **admin)
    assert len(service.asked("validate")) == 1


def test_a_late_renewal_counts_as_soon_as_somebody_looks(service, admin) -> None:
    _post("", {"key": KEY}, admin)
    _publications(1)
    _past_its_end(20)
    service.answers["validate"] = {"status": "expired", "expires_at": None}
    assert _get(admin)["licence"]["active"] is False

    service.answers["validate"] = {"status": "active", "expires_at": _grant()["expires_at"]}
    Installation.objects.update(licence_checked_at=timezone.now() - timedelta(minutes=2))
    assert _get(admin)["licence"]["active"] is False
    asked = Client().get("/api/v1/installation?check=1", **admin).json()
    assert asked["publications"]["limit"] == 5
