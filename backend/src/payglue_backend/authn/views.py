# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
import logging
import re

from django.db import transaction
from rest_framework import status
from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import CharField, Serializer
from rest_framework.views import APIView

from payglue_backend.authn.authentication import SupabaseBearerAuthentication
from payglue_backend.authn.lifecycle_emails import send_account_deleted_email
from payglue_backend.authn.step_up import (
    StepUpError,
    StepUpUnavailable,
    issue_challenge,
    require_step_up,
    verify_challenge,
)
from payglue_backend.authn.verifier import (
    AuthVerificationUnavailableError,
    ExpiredAuthTokenError,
    InvalidAuthTokenError,
    get_auth_token_verifier,
)
from payglue_backend.http.throttling import DynamicScopedRateThrottle
from payglue_backend.tenants.cascade_delete import (
    clear_shared_tenant_billing_links,
    delete_tenant_cascade,
    sole_and_shared_tenants,
)
from payglue_backend.tenants.models import (
    StepUpChallenge,
    Tenant,
    TenantMembership,
    UserProfile,
)

logger = logging.getLogger(__name__)


class HasUserProfile(BasePermission):
    def has_permission(self, request: Request, view: object) -> bool:
        del view
        return getattr(request, "user_profile", None) is not None


_BEARER_PATTERN = re.compile(
    r"^Bearer\s+(?P<token>[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$",
    flags=re.IGNORECASE,
)


class AuthSessionView(APIView):
    authentication_classes: list[type] = []
    permission_classes: list[type] = []
    throttle_classes = [DynamicScopedRateThrottle]
    throttle_scope = "auth_session"

    def post(self, request: Request) -> Response:
        auth_header = request.headers.get("Authorization")
        if auth_header is None:
            return Response(
                {"detail": "Authorization header is required."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        match = _BEARER_PATTERN.match(auth_header)
        if match is None:
            return Response(
                {"detail": "Authorization header must be Bearer <jwt>."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        token = match.group("token")
        token_verifier = get_auth_token_verifier()
        try:
            claims = token_verifier.verify(token)
        except ExpiredAuthTokenError:
            return Response(
                {"detail": "Authentication token is expired."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        except InvalidAuthTokenError:
            return Response(
                {"detail": "Authentication token is invalid."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        except AuthVerificationUnavailableError:
            return Response(
                {"detail": "Authentication service is unavailable."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        profile = UserProfile.objects.filter(firebase_uid=claims.firebase_uid).first()
        if profile is None:
            return Response(
                {"detail": "Authentication token is invalid."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        request.user_profile = profile
        # Paused publications are listed too, so the dashboard can say so.
        memberships = list(
            TenantMembership.objects.filter(
                user_profile=profile,
                tenant__status__in=[Tenant.Status.ACTIVE, Tenant.Status.PAUSED],
            )
            .select_related("tenant")
            .order_by("tenant__slug")
        )

        return Response(
            {
                "user": {
                    "id": profile.id,
                    "firebase_uid": profile.firebase_uid,
                    "email": profile.email,
                },
                "memberships": [
                    {
                        "tenant_slug": membership.tenant.slug,
                        "role": membership.role,
                        "status": membership.tenant.status,
                    }
                    for membership in memberships
                ],
            },
            status=status.HTTP_200_OK,
        )


class _StepUpRequestSerializer(Serializer):
    purpose = CharField(max_length=32)


class _StepUpVerifySerializer(Serializer):
    purpose = CharField(max_length=32)
    code = CharField(max_length=16)


class StepUpRequestView(APIView):
    """Mail a confirmation code."""

    authentication_classes = [SupabaseBearerAuthentication]
    throttle_classes = [DynamicScopedRateThrottle]
    throttle_scope = "auth_step_up_request"

    def post(self, request: Request) -> Response:
        serializer = _StepUpRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            issued = issue_challenge(request.user, serializer.validated_data["purpose"])
        except StepUpError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except StepUpUnavailable as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({"method": issued.method})


class StepUpVerifyView(APIView):
    """Check the code and hand back a single-use grant token (PG-203)."""

    authentication_classes = [SupabaseBearerAuthentication]
    throttle_classes = [DynamicScopedRateThrottle]
    throttle_scope = "auth_step_up_verify"

    def post(self, request: Request) -> Response:
        serializer = _StepUpVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = verify_challenge(
                request.user,
                serializer.validated_data["purpose"],
                serializer.validated_data["code"],
            )
        except StepUpError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except StepUpUnavailable as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({"token": token})


class DeleteAccountView(APIView):
    """Deletes the account, the publications only this person owns, and
    everything stored for them. Publications with another owner stay."""

    authentication_classes = [SupabaseBearerAuthentication]
    throttle_classes = [DynamicScopedRateThrottle]
    throttle_scope = "auth_step_up_verify"

    def delete(self, request: Request) -> Response:
        profile = request.user_profile
        try:
            require_step_up(request, profile, StepUpChallenge.Purpose.DELETE_ACCOUNT)
        except StepUpError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)

        deleted_email = profile.email
        sole_owner_tenants, shared_tenants = sole_and_shared_tenants(profile)
        with transaction.atomic():
            clear_shared_tenant_billing_links(profile, shared_tenants)
            for tenant in sole_owner_tenants:
                delete_tenant_cascade(tenant)
            profile.delete()

        send_account_deleted_email(deleted_email)
        return Response(status=status.HTTP_204_NO_CONTENT)
