# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
import re
from urllib.parse import urlsplit

from django.conf import settings
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from payglue_backend import __version__
from payglue_backend.authn.authentication import SupabaseBearerAuthentication
from payglue_backend.core.public_urls import app_base, app_host
from payglue_backend.installation import licence, updates
from payglue_backend.installation.models import Installation
from payglue_backend.tenants.models import Tenant, TenantMembership, UserProfile
from payglue_backend.tenants.views import HasUserProfile

_KEY = re.compile(r"[A-Z0-9]{5}(-[A-Z0-9]{5}){4}")
_EMAIL = re.compile(r"[^\s@]{1,64}@[^\s@]{1,250}")
_CHECKOUT_ID = re.compile(r"[A-Za-z0-9_-]{4,128}")
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "0.0.0.0"}


def runs_locally() -> bool:
    """A local installation is for trying things out and gets no offer to buy."""
    if settings.INSTALLATION_MODE in ("local", "server"):
        return settings.INSTALLATION_MODE == "local"
    host = app_host()
    return host in _LOCAL_HOSTS or host.endswith(".localhost")


def can_manage(profile: UserProfile) -> bool:
    """The licence belongs to the installation, so it is up to the first account.

    Older installations have no account marked as the first one. There it is
    whoever owns a publication.
    """
    if UserProfile.objects.filter(is_first_account=True).exists():
        return profile.is_first_account
    return TenantMembership.objects.filter(
        user_profile=profile, role=TenantMembership.Role.OWNER
    ).exists()


def _ended_because(installation: Installation) -> str:
    state = installation.licence_state
    # Still marked active, but past the grace period.
    return "expired" if state == Installation.LicenceState.ACTIVE else state


def describe(installation: Installation, profile: UserProfile) -> dict[str, object]:
    manage = can_manage(profile)
    held = None
    if installation.licence_key_enc:
        active = licence.is_active(installation)
        held = {
            "active": active,
            "reason": None if active else _ended_because(installation),
            "plan": installation.licence_plan,
            "billing": installation.licence_billing,
            "expires_at": installation.licence_expires_at,
            "key_end": licence.key_end(installation) if manage else "",
        }
    return {
        "version": __version__,
        "local": runs_locally(),
        "can_manage": manage,
        "publications": {
            "used": Tenant.objects.count(),
            "limit": licence.publication_limit(installation),
            "free": licence.FREE_PUBLICATION_LIMIT,
        },
        "licence": held,
        "updates": {
            "enabled": installation.update_check_enabled,
            "due": updates.check_due(installation),
            "checked_at": installation.releases_checked_at,
            "available": updates.available_update(installation),
        },
    }


class _InstallationAPIView(APIView):
    authentication_classes = [SupabaseBearerAuthentication]
    permission_classes = [HasUserProfile]

    def answer(self, request: Request, installation: Installation) -> Response:
        return Response(describe(installation, request.user_profile))


class InstallationView(_InstallationAPIView):
    def get(self, request: Request) -> Response:
        """With ?adding=1 somebody wants one more publication than is free. A
        licence that has ended is asked again then, it may have been renewed."""
        installation = Installation.load()
        adding = request.query_params.get("adding") == "1"
        licence.refresh(
            installation,
            beyond_free=adding
            and not licence.is_active(installation)
            and Tenant.objects.count() >= licence.FREE_PUBLICATION_LIMIT,
        )
        return self.answer(request, installation)

    def patch(self, request: Request) -> Response:
        if not can_manage(request.user_profile):
            return _not_yours()
        enabled = request.data.get("update_check")
        if not isinstance(enabled, bool):
            return Response(
                {"update_check": ["Must be true or false."]}, status=status.HTTP_400_BAD_REQUEST
            )
        installation = Installation.load()
        installation.update_check_enabled = enabled
        installation.save(update_fields=["update_check_enabled", "updated_at"])
        return self.answer(request, installation)


class ReleasesView(_InstallationAPIView):
    throttle_scope = "update_check"

    def get(self, request: Request) -> Response:
        installation = Installation.load()
        if updates.check_due(installation):
            updates.check(installation)
        return self._releases(request, installation, None)

    def post(self, request: Request) -> Response:
        """The button. Works with the automatic check switched off as well."""
        installation = Installation.load()
        return self._releases(request, installation, updates.check(installation))

    def _releases(self, request: Request, installation: Installation, worked: bool | None) -> Response:
        return Response(
            {
                "releases": updates.history(installation),
                "worked": worked,
                "installation": describe(installation, request.user_profile),
            }
        )


def _not_yours() -> Response:
    return Response(
        {"detail": "Only the administrator of this installation can do this."},
        status=status.HTTP_403_FORBIDDEN,
    )


class _LicenceAPIView(_InstallationAPIView):
    """Everything that changes the licence."""

    throttle_scope = "licence"

    def handle_exception(self, exc: Exception) -> Response:
        if isinstance(exc, licence.LicenceServiceUnavailable):
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        if isinstance(exc, licence.LicenceError):
            code = status.HTTP_409_CONFLICT if exc.code == "in_use" else status.HTTP_400_BAD_REQUEST
            return Response({"detail": str(exc), "code": exc.code}, status=code)
        return super().handle_exception(exc)

    def refusal(self, request: Request) -> Response | None:
        if not can_manage(request.user_profile):
            return _not_yours()
        if runs_locally():
            return Response(
                {"detail": "A local installation runs up to 3 publications."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return None


class LicenceView(_LicenceAPIView):
    def post(self, request: Request) -> Response:
        """Enter a key by hand."""
        refused = self.refusal(request)
        if refused:
            return refused
        key = str(request.data.get("key", "")).strip().upper()
        if not _KEY.fullmatch(key):
            return Response(
                {
                    "detail": "This is not a licence key. Copy it from your receipt: "
                    "five groups of five characters."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Moving a key takes it away from another installation, so it needs the
        # address it was bought with. It is passed on and not stored.
        email = ""
        if request.data.get("move") is True:
            email = str(request.data.get("email", "")).strip()
            if not _EMAIL.fullmatch(email):
                return Response(
                    {"detail": licence.MESSAGES["wrong_email"], "code": "wrong_email"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        installation = Installation.load()
        licence.enter_key(installation, key, buyer_email=email)
        return self.answer(request, installation)

    def delete(self, request: Request) -> Response:
        if not can_manage(request.user_profile):
            return _not_yours()
        installation = Installation.load()
        licence.remove(installation)
        return self.answer(request, installation)


class LicenceCheckoutView(_LicenceAPIView):
    def post(self, request: Request) -> Response:
        refused = self.refusal(request)
        if refused:
            return refused
        plan, billing = request.data.get("plan"), request.data.get("billing")
        if plan not in licence.PLANS or billing not in licence.BILLING_PERIODS:
            return Response({"detail": "Unknown edition."}, status=status.HTTP_400_BAD_REQUEST)
        # Where the dashboard is, so the checkout can send the buyer back. The
        # address from the configuration, never one the browser claims.
        base = app_base()
        if urlsplit(base).scheme not in ("http", "https"):
            return Response(
                {"detail": "Set PUBLIC_APP_BASE_URL first, so the checkout can send you back here."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        url = licence.start_checkout(Installation.load(), plan, billing, f"{base}/editions")
        return Response({"url": url})


class LicenceClaimView(_LicenceAPIView):
    def post(self, request: Request) -> Response:
        refused = self.refusal(request)
        if refused:
            return refused
        checkout_id = str(request.data.get("checkout_id", ""))
        if not _CHECKOUT_ID.fullmatch(checkout_id):
            return Response(
                {"detail": licence.MESSAGES["unknown_checkout"]}, status=status.HTTP_400_BAD_REQUEST
            )
        installation = Installation.load()
        if not licence.claim_purchase(installation, checkout_id):
            return Response({"pending": True}, status=status.HTTP_202_ACCEPTED)
        return self.answer(request, installation)


class LicencePortalView(_LicenceAPIView):
    def post(self, request: Request) -> Response:
        if not can_manage(request.user_profile):
            return _not_yours()
        return Response({"url": licence.billing_portal(Installation.load())})
