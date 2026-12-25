# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
import logging
import re

from django.db import IntegrityError

logger = logging.getLogger(__name__)
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import SAFE_METHODS
from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from payglue_backend.authn import local_identity
from payglue_backend.authn.step_up import StepUpError, require_step_up
from payglue_backend.authn.authentication import SupabaseBearerAuthentication
from payglue_backend.authn.invitations import normalize_email
from payglue_backend.authn.rbac import resolve_tenant_membership
from payglue_backend.core.errors import PlanLimitExceededError
from payglue_backend.core.models import TenantContext
from payglue_backend.tenants.audit import write_public_audit_event
# Canonical list of every slug-string-keyed model; maintained for the delete
# cascade (PG-187), reused here so a rename can't silently miss one.
from payglue_backend.tenants.cascade_delete import (
    TENANT_SLUG_CONTENT_MODELS,
    WEBHOOK_LOG_MODELS,
    delete_slug_data,
    delete_tenant_cascade,
)

from payglue_backend.authn.lifecycle_emails import (
    send_owner_transfer_confirmed_email,
    send_owner_transfer_proposed_email,
    send_owner_transfer_rejected_email,
    send_owner_transfer_request_email,
    send_team_member_removed_emails,
)
from payglue_backend.tenants.models import (
    OwnershipTransferRequest,
    PublicAuditEvent,
    Tenant,
    TenantMembership,
    UserProfile,
    StepUpChallenge,
)
from payglue_backend.tenants.plan_limits import check_new_tenant_limit
from payglue_backend.tenants.serializers import (
    TenantCreateSerializer,
    TenantMembershipSummarySerializer,
    TeamMemberCreateSerializer,
    TeamMemberRoleUpdateSerializer,
    TeamMembershipSerializer,
)


class HasUserProfile(BasePermission):
    def has_permission(self, request: Request, view: object) -> bool:
        del view
        return getattr(request, "user_profile", None) is not None


class BillingReadBillingAdminOrOwnerWrite(BasePermission):
    def has_permission(self, request: Request, view: object) -> bool:
        del view
        membership = resolve_tenant_membership(request)
        if membership is None:
            return False
        if request.method in SAFE_METHODS:
            return True
        return membership.role in {
            TenantMembership.Role.OWNER,
            TenantMembership.Role.BILLING_ADMIN,
        }


class OwnerOrAdminOnly(BasePermission):
    def has_permission(self, request: Request, view: object) -> bool:
        del view
        membership = resolve_tenant_membership(request)
        if membership is None:
            return False
        return membership.role in {
            TenantMembership.Role.OWNER,
            TenantMembership.Role.ADMIN,
        }


class TenantDetailView(APIView):
    authentication_classes = [SupabaseBearerAuthentication]
    permission_classes = [HasUserProfile]

    def _get_owner_membership(self, request: Request, tenant_slug: str) -> "TenantMembership | None":
        return (
            TenantMembership.objects.filter(
                user_profile=request.user_profile,
                tenant__slug=tenant_slug,
                role=TenantMembership.Role.OWNER,
            )
            .select_related("tenant")
            .first()
        )

    def get(self, request: Request, tenant_slug: str) -> Response:
        membership = (
            TenantMembership.objects.filter(
                user_profile=request.user_profile, tenant__slug=tenant_slug
            )
            .select_related("tenant")
            .first()
        )
        if membership is None:
            return Response(
                {"detail": "Not found or insufficient permissions."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(
            {
                "slug": membership.tenant.slug,
                "webhook_secret": membership.tenant.webhook_secret,
            }
        )

    def patch(self, request: Request, tenant_slug: str) -> Response:
        membership = self._get_owner_membership(request, tenant_slug)
        if membership is None:
            existing = TenantMembership.objects.filter(
                user_profile=request.user_profile, tenant__slug=tenant_slug
            ).values_list("role", flat=True).first()
            if existing:
                return Response(
                    {"detail": f"Insufficient permissions. Your role is '{existing}', owner required."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            return Response(
                {"detail": "Not found or insufficient permissions."},
                status=status.HTTP_404_NOT_FOUND,
            )
        tenant = membership.tenant
        new_slug = request.data.get("slug", tenant.slug)
        if new_slug != tenant.slug:
            if Tenant.objects.filter(slug=new_slug).exclude(pk=tenant.pk).exists():
                return Response({"slug": ["This slug is already taken."]}, status=status.HTTP_400_BAD_REQUEST)
            if not re.match(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$", new_slug):
                return Response({"slug": ["Slug must use lowercase letters, numbers, and hyphens."]}, status=status.HTTP_400_BAD_REQUEST)
            old_slug = tenant.slug
            # Everything in TENANT_SLUG_CONTENT_MODELS/WEBHOOK_LOG_MODELS hangs
            # on the slug *string*, not a ForeignKey. Renaming only the Tenant
            # row (as this did until 2026-07-26) orphaned every saved provider
            # credential, config, mapping and event log under the old slug --
            # the dashboard then showed all connections as never configured.
            # One transaction, so a partial re-key can't strand half the data.
            with transaction.atomic():
                # Same as on creation: nothing an earlier publication left under
                # the free slug may end up in this one.
                delete_slug_data(new_slug)
                Tenant.objects.filter(pk=tenant.pk).update(slug=new_slug, updated_at=timezone.now())
                for _label, model, _display in TENANT_SLUG_CONTENT_MODELS:
                    model.objects.filter(tenant_slug=old_slug).update(tenant_slug=new_slug)
                for _label, model in WEBHOOK_LOG_MODELS:
                    model.objects.filter(tenant_slug=old_slug).update(tenant_slug=new_slug)
            tenant.slug = new_slug
        return Response({"slug": tenant.slug})

    def delete(self, request: Request, tenant_slug: str) -> Response:
        membership = self._get_owner_membership(request, tenant_slug)
        if membership is None:
            existing = TenantMembership.objects.filter(
                user_profile=request.user_profile, tenant__slug=tenant_slug
            ).values_list("role", flat=True).first()
            if existing:
                return Response(
                    {"detail": f"Insufficient permissions. Your role is '{existing}', owner required."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            return Response(
                {"detail": "Not found or insufficient permissions."},
                status=status.HTTP_404_NOT_FOUND,
            )
        # Not membership.tenant.delete(): connections, credentials, mappings and
        # events hang on the slug rather than on a foreign key, so they would
        # stay behind and belong to the next person who takes the free slug.
        with transaction.atomic():
            delete_tenant_cascade(membership.tenant)
        return Response(status=status.HTTP_204_NO_CONTENT)


class TenantSlugCheckView(APIView):
    authentication_classes = [SupabaseBearerAuthentication]
    permission_classes = [HasUserProfile]

    def get(self, request: Request) -> Response:
        slug = request.query_params.get("slug", "").strip()
        if not slug:
            return Response({"available": False, "error": "slug is required"}, status=status.HTTP_400_BAD_REQUEST)
        available = not Tenant.objects.filter(slug=slug).exists()
        return Response({"available": available})


class TenantCollectionView(APIView):
    authentication_classes = [SupabaseBearerAuthentication]
    permission_classes = [HasUserProfile]

    def get(self, request: Request) -> Response:
        memberships = (
            TenantMembership.objects.filter(
                user_profile=request.user_profile,
                tenant__status=Tenant.Status.ACTIVE,
            )
            .select_related("tenant")
            .order_by("tenant__slug")
        )
        serializer = TenantMembershipSummarySerializer(memberships, many=True)
        return Response(serializer.data)

    def post(self, request: Request) -> Response:
        serializer = TenantCreateSerializer(
            data=request.data,
            context={"user_profile": request.user_profile},
        )
        serializer.is_valid(raise_exception=True)

        try:
            check_new_tenant_limit()
        except PlanLimitExceededError as exc:
            return Response(
                {"detail": str(exc), "upgrade_required": True},
                status=status.HTTP_402_PAYMENT_REQUIRED,
            )

        try:
            membership = serializer.save()
        except IntegrityError:
            return Response(
                {"slug": ["Tenant slug already exists."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            TenantMembershipSummarySerializer(membership).data,
            status=status.HTTP_201_CREATED,
        )


class TeamCollectionView(APIView):
    authentication_classes = [SupabaseBearerAuthentication]
    permission_classes = [HasUserProfile]

    def _require_tenant_context(self, request: Request, tenant_slug: str) -> Tenant:
        tenant_ctx = getattr(request, "tenant_ctx", None)
        if (
            not isinstance(tenant_ctx, TenantContext)
            or tenant_ctx.tenant_slug != tenant_slug
        ):
            raise Tenant.DoesNotExist
        return Tenant.objects.get(id=tenant_ctx.tenant_id, slug=tenant_slug)

    def _require_write_membership(self, request: Request) -> TenantMembership | None:
        membership = resolve_tenant_membership(request)
        if membership is None:
            return None
        if membership.role not in {
            TenantMembership.Role.OWNER,
            TenantMembership.Role.ADMIN,
        }:
            return None
        return membership

    def get(self, request: Request, tenant_slug: str) -> Response:
        try:
            tenant = self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        if resolve_tenant_membership(request) is None:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        memberships = TenantMembership.objects.filter(tenant=tenant).select_related(
            "user_profile"
        )
        serializer = TeamMembershipSerializer(memberships, many=True)
        return Response(serializer.data)

    def post(self, request: Request, tenant_slug: str) -> Response:
        try:
            tenant = self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        actor_membership = self._require_write_membership(request)
        if actor_membership is None:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        serializer = TeamMemberCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data.get("email")
        firebase_uid = serializer.validated_data.get("firebase_uid")
        requested_role = serializer.validated_data["role"]

        # PG-182: exactly one owner per tenant -- a member is never added as
        # owner. Ownership only moves via the confirmed transfer flow.
        if requested_role == TenantMembership.Role.OWNER:
            return Response(
                {"detail": "A member cannot be added as owner; use the ownership-transfer flow."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        invited_new_account = False

        if email and firebase_uid:
            firebase_uid_str = str(firebase_uid)
            email_str = str(email)
            uid_profile = UserProfile.objects.filter(
                firebase_uid=firebase_uid_str
            ).first()
            email_profile = UserProfile.objects.filter(email=email_str).first()

            if uid_profile and email_profile and uid_profile.id != email_profile.id:
                return Response(
                    {"detail": "firebase_uid/email mismatch."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if uid_profile is not None:
                if uid_profile.email != email_str:
                    return Response(
                        {"detail": "firebase_uid/email mismatch."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                user_profile = uid_profile
            elif email_profile is not None:
                if email_profile.firebase_uid != firebase_uid_str:
                    return Response(
                        {"detail": "firebase_uid/email mismatch."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                user_profile = email_profile
            else:
                return Response(
                    {"detail": "User profile for email/firebase_uid was not found."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        elif email:
            email_str = normalize_email(str(email))
            user_profile = UserProfile.objects.filter(email=email_str).first()
            if user_profile is None:
                # Nobody has an account under this address yet. Create one with
                # a password nobody knows and mail a link to set their own.
                # Account and mail belong together: without the link nobody can
                # get into the account, so a mail that cannot be sent undoes it.
                try:
                    user_profile = local_identity.invite_user(
                        email_str,
                        invited_by=actor_membership.user_profile.email,
                        tenant_slug=tenant.slug,
                    )
                except local_identity.InviteError as exc:
                    return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
                invited_new_account = True
        else:
            user_profile = UserProfile.objects.filter(
                firebase_uid=str(firebase_uid)
            ).first()
            if user_profile is None:
                return Response(
                    {"detail": "User profile for firebase_uid was not found."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        membership, created = TenantMembership.objects.get_or_create(
            tenant=tenant,
            user_profile=user_profile,
            defaults={"role": requested_role},
        )
        if not created:
            return Response(
                {"detail": "Membership already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        write_public_audit_event(
            tenant=tenant,
            actor_membership=actor_membership,
            event_type=PublicAuditEvent.EventType.TEAM_MEMBER_CREATED,
            target_type="membership",
            target_id=str(membership.id),
            metadata={
                "role": membership.role,
                "user_profile_id": membership.user_profile_id,
            },
        )
        response_data = TeamMembershipSerializer(membership).data
        response_data["invited_new_account"] = invited_new_account
        return Response(response_data, status=status.HTTP_201_CREATED)


class TeamMembershipDetailView(APIView):
    authentication_classes = [SupabaseBearerAuthentication]
    permission_classes = [HasUserProfile]

    def _require_tenant_context(self, request: Request, tenant_slug: str) -> Tenant:
        tenant_ctx = getattr(request, "tenant_ctx", None)
        if (
            not isinstance(tenant_ctx, TenantContext)
            or tenant_ctx.tenant_slug != tenant_slug
        ):
            raise Tenant.DoesNotExist
        return Tenant.objects.get(id=tenant_ctx.tenant_id, slug=tenant_slug)

    def _require_write_membership(self, request: Request) -> TenantMembership | None:
        membership = resolve_tenant_membership(request)
        if membership is None:
            return None
        if membership.role not in {
            TenantMembership.Role.OWNER,
            TenantMembership.Role.ADMIN,
        }:
            return None
        return membership

    def _owner_count(self, tenant: Tenant) -> int:
        return TenantMembership.objects.filter(
            tenant=tenant,
            role=TenantMembership.Role.OWNER,
        ).count()

    def patch(self, request: Request, tenant_slug: str, membership_id: int) -> Response:
        try:
            tenant = self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        actor_membership = self._require_write_membership(request)
        if actor_membership is None:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        serializer = TeamMemberRoleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_role = serializer.validated_data["role"]
        # PG-182: exactly one owner per tenant. Promoting someone to owner is
        # not a direct role edit -- it goes through the confirmed ownership
        # transfer flow (the current owner must approve it).
        if new_role == TenantMembership.Role.OWNER:
            return Response(
                {"detail": "Ownership changes go through the ownership-transfer flow."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        with transaction.atomic():
            membership = (
                TenantMembership.objects.select_for_update()
                .filter(
                    id=membership_id,
                    tenant=tenant,
                )
                .select_related("user_profile")
                .first()
            )
            if membership is None:
                return Response(
                    {"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND
                )

            if (
                actor_membership.role == TenantMembership.Role.ADMIN
                and new_role == TenantMembership.Role.OWNER
            ):
                return Response(
                    {"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN
                )

            if (
                actor_membership.role == TenantMembership.Role.ADMIN
                and membership.role == TenantMembership.Role.OWNER
            ):
                return Response(
                    {"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN
                )

            if membership.role == TenantMembership.Role.OWNER:
                owner_count = (
                    TenantMembership.objects.select_for_update()
                    .filter(
                        tenant=tenant,
                        role=TenantMembership.Role.OWNER,
                    )
                    .count()
                )
                if new_role != TenantMembership.Role.OWNER and owner_count <= 1:
                    return Response(
                        {"detail": "Cannot demote the last owner."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            membership.role = new_role
            membership.save(update_fields=["role", "updated_at"])
        write_public_audit_event(
            tenant=tenant,
            actor_membership=actor_membership,
            event_type=PublicAuditEvent.EventType.TEAM_MEMBER_ROLE_UPDATED,
            target_type="membership",
            target_id=str(membership.id),
            metadata={"role": membership.role},
        )
        return Response(TeamMembershipSerializer(membership).data)

    def delete(
        self, request: Request, tenant_slug: str, membership_id: int
    ) -> Response:
        try:
            tenant = self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        actor_membership = self._require_write_membership(request)
        if actor_membership is None:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            membership = (
                TenantMembership.objects.select_for_update()
                .filter(id=membership_id, tenant=tenant)
                .first()
            )
            if membership is None:
                return Response(
                    {"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND
                )

            if (
                actor_membership.role == TenantMembership.Role.ADMIN
                and membership.role == TenantMembership.Role.OWNER
            ):
                return Response(
                    {"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN
                )

            if membership.role == TenantMembership.Role.OWNER:
                owner_count = (
                    TenantMembership.objects.select_for_update()
                    .filter(
                        tenant=tenant,
                        role=TenantMembership.Role.OWNER,
                    )
                    .count()
                )
                if owner_count <= 1:
                    return Response(
                        {"detail": "Cannot remove the last owner."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            removed_id = str(membership.id)
            # Read before the delete: afterwards the row, and with it the
            # address we have to write to, is gone.
            removed_email = membership.user_profile.email
            removed_role = membership.get_role_display()
            # Every owner, so a removal cannot be hidden from the people
            # answerable for the publication, plus whoever performed it (an
            # admin is not necessarily an owner). Collected inside the
            # transaction so a concurrent change cannot skip a recipient.
            notice_recipients = list(
                TenantMembership.objects.filter(
                    tenant=tenant, role=TenantMembership.Role.OWNER
                )
                .exclude(id=membership.id)
                .values_list("user_profile__email", flat=True)
            )
            notice_recipients.append(actor_membership.user_profile.email)
            membership.delete()
        write_public_audit_event(
            tenant=tenant,
            actor_membership=actor_membership,
            event_type=PublicAuditEvent.EventType.TEAM_MEMBER_REMOVED,
            target_type="membership",
            target_id=removed_id,
            metadata={},
        )
        # After the commit: the removal is the fact, the mail is the receipt.
        # Sending inside the transaction would risk mailing about something a
        # later rollback undid.
        send_team_member_removed_emails(
            removed_email=removed_email,
            removed_role=removed_role,
            actor_email=actor_membership.user_profile.email,
            tenant_slug=tenant.slug,
            notice_recipients=notice_recipients,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class _TenantContextMixin:
    def _require_tenant_context(self, request: Request, tenant_slug: str) -> Tenant:
        tenant_ctx = getattr(request, "tenant_ctx", None)
        if (
            not isinstance(tenant_ctx, TenantContext)
            or tenant_ctx.tenant_slug != tenant_slug
        ):
            raise Tenant.DoesNotExist
        return Tenant.objects.get(id=tenant_ctx.tenant_id, slug=tenant_slug)


def _serialize_transfer(tr: OwnershipTransferRequest | None) -> dict | None:
    if tr is None:
        return None
    return {
        "id": tr.id,
        "status": tr.status,
        "current_owner_email": tr.current_owner.email,
        "new_owner_email": tr.new_owner.email,
        "requested_by_email": tr.requested_by.email,
        "created_at": tr.created_at.isoformat(),
    }


class OwnershipTransferView(_TenantContextMixin, APIView):
    """PG-182: GET the tenant's pending ownership transfer (if any); POST to
    request one. Requesting is allowed for owners and admins; the current
    owner alone confirms/rejects it (see OwnershipTransferActionView)."""

    authentication_classes = [SupabaseBearerAuthentication]
    permission_classes = [HasUserProfile]

    def _pending(self, tenant: Tenant) -> OwnershipTransferRequest | None:
        return (
            OwnershipTransferRequest.objects.filter(
                tenant=tenant, status=OwnershipTransferRequest.Status.PENDING
            )
            .select_related("current_owner", "new_owner", "requested_by")
            .first()
        )

    def get(self, request: Request, tenant_slug: str) -> Response:
        try:
            tenant = self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        if resolve_tenant_membership(request) is None:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        return Response({"pending": _serialize_transfer(self._pending(tenant))})

    def post(self, request: Request, tenant_slug: str) -> Response:
        try:
            tenant = self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        actor = resolve_tenant_membership(request)
        if actor is None or actor.role not in {
            TenantMembership.Role.OWNER,
            TenantMembership.Role.ADMIN,
        }:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        membership_id = request.data.get("new_owner_membership_id")
        if not membership_id:
            return Response(
                {"detail": "new_owner_membership_id is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            target = (
                TenantMembership.objects.select_for_update()
                .filter(id=membership_id, tenant=tenant)
                .select_related("user_profile")
                .first()
            )
            if target is None:
                return Response({"detail": "Member not found."}, status=status.HTTP_404_NOT_FOUND)
            if target.role == TenantMembership.Role.OWNER:
                return Response(
                    {"detail": "That member is already the owner."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            owner_m = (
                TenantMembership.objects.select_for_update()
                .filter(tenant=tenant, role=TenantMembership.Role.OWNER)
                .select_related("user_profile")
                .first()
            )
            if owner_m is None:
                return Response(
                    {"detail": "This tenant has no owner."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if OwnershipTransferRequest.objects.filter(
                tenant=tenant, status=OwnershipTransferRequest.Status.PENDING
            ).exists():
                return Response(
                    {"detail": "An ownership transfer is already pending."},
                    status=status.HTTP_409_CONFLICT,
                )
            transfer = OwnershipTransferRequest.objects.create(
                tenant=tenant,
                current_owner=owner_m.user_profile,
                new_owner=target.user_profile,
                requested_by=actor.user_profile,
            )

        send_owner_transfer_request_email(
            owner_m.user_profile.email, target.user_profile.email, tenant.slug
        )
        # The proposed owner is told separately that they were nominated -- the
        # mail above is the current owner's confirm/reject decision and must not
        # go to the person the publication would move to.
        send_owner_transfer_proposed_email(
            owner_m.user_profile.email, target.user_profile.email, tenant.slug
        )
        write_public_audit_event(
            tenant=tenant,
            actor_membership=actor,
            event_type=PublicAuditEvent.EventType.OWNERSHIP_TRANSFER_REQUESTED,
            target_type="ownership_transfer",
            target_id=str(transfer.id),
            metadata={"new_owner": target.user_profile.email},
        )
        return Response(_serialize_transfer(transfer), status=status.HTTP_201_CREATED)


class OwnershipTransferActionView(_TenantContextMixin, APIView):
    """PG-182: confirm / reject / cancel the pending ownership transfer.
    confirm and reject are the CURRENT owner's decision only; cancel can be
    done by the requester or any owner/admin. On confirm the new member becomes
    owner and the old owner stays on as an admin."""

    authentication_classes = [SupabaseBearerAuthentication]
    permission_classes = [HasUserProfile]

    def post(self, request: Request, tenant_slug: str) -> Response:
        try:
            tenant = self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        actor = resolve_tenant_membership(request)
        if actor is None:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        action = request.data.get("action")
        if action not in {"confirm", "reject", "cancel"}:
            return Response(
                {"detail": "action must be confirm, reject or cancel."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # PG-203: only "confirm" needs re-confirmation. Reject and cancel leave
        # everything as it was, so a code prompt there would be friction that
        # buys nothing. Checked here rather than in the frontend dialog: a
        # confirmation the client can skip by calling the API directly is not a
        # control. Outside the transaction so the grant write does not happen
        # while the transfer rows are locked.
        if action == "confirm":
            try:
                require_step_up(
                    request, request.user_profile, StepUpChallenge.Purpose.OWNER_TRANSFER
                )
            except StepUpError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            transfer = (
                OwnershipTransferRequest.objects.select_for_update()
                .filter(tenant=tenant, status=OwnershipTransferRequest.Status.PENDING)
                .select_related("current_owner", "new_owner", "requested_by")
                .first()
            )
            if transfer is None:
                return Response(
                    {"detail": "No pending ownership transfer."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            is_current_owner = request.user_profile.id == transfer.current_owner_id

            if action in {"confirm", "reject"} and not is_current_owner:
                return Response(
                    {"detail": "Only the current owner can confirm or reject the transfer."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if action == "cancel" and not (
                actor.role in {TenantMembership.Role.OWNER, TenantMembership.Role.ADMIN}
                or request.user_profile.id == transfer.requested_by_id
            ):
                return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

            if action == "confirm":
                new_owner_m = (
                    TenantMembership.objects.select_for_update()
                    .filter(tenant=tenant, user_profile=transfer.new_owner)
                    .first()
                )
                old_owner_m = (
                    TenantMembership.objects.select_for_update()
                    .filter(tenant=tenant, user_profile=transfer.current_owner)
                    .first()
                )
                if new_owner_m is None or old_owner_m is None:
                    return Response(
                        {"detail": "A member in this transfer is no longer in the team."},
                        status=status.HTTP_409_CONFLICT,
                    )
                old_owner_m.role = TenantMembership.Role.ADMIN
                old_owner_m.save(update_fields=["role", "updated_at"])
                new_owner_m.role = TenantMembership.Role.OWNER
                new_owner_m.save(update_fields=["role", "updated_at"])
                transfer.status = OwnershipTransferRequest.Status.CONFIRMED
            elif action == "reject":
                transfer.status = OwnershipTransferRequest.Status.REJECTED
            else:
                transfer.status = OwnershipTransferRequest.Status.CANCELLED
            transfer.resolved_at = timezone.now()
            transfer.save(update_fields=["status", "resolved_at"])

        # Everyone involved hears how it ended, including whoever just clicked:
        # an ownership change is security-relevant, so a receipt is the point.
        # Duplicates are collapsed downstream (one person can be two parties).
        parties = [
            transfer.current_owner.email,
            transfer.new_owner.email,
            transfer.requested_by.email,
        ]
        if action == "confirm":
            send_owner_transfer_confirmed_email(
                transfer.current_owner.email, transfer.new_owner.email, tenant.slug, parties
            )
        else:
            # reject and cancel look identical from the outside: nothing changed.
            send_owner_transfer_rejected_email(
                transfer.current_owner.email, transfer.new_owner.email, tenant.slug, parties
            )

        event_type = {
            "confirm": PublicAuditEvent.EventType.OWNERSHIP_TRANSFER_CONFIRMED,
            "reject": PublicAuditEvent.EventType.OWNERSHIP_TRANSFER_REJECTED,
            "cancel": PublicAuditEvent.EventType.OWNERSHIP_TRANSFER_REJECTED,
        }[action]
        write_public_audit_event(
            tenant=tenant,
            actor_membership=actor,
            event_type=event_type,
            target_type="ownership_transfer",
            target_id=str(transfer.id),
            metadata={"action": action, "new_owner": transfer.new_owner.email},
        )
        return Response(_serialize_transfer(transfer))


class _PolarBaseMixin:
    authentication_classes = [SupabaseBearerAuthentication]
    permission_classes = [BillingReadBillingAdminOrOwnerWrite]

    def _require_tenant_context(self, request: Request, tenant_slug: str) -> "Tenant":
        tenant_ctx = getattr(request, "tenant_ctx", None)
        if (
            not isinstance(tenant_ctx, TenantContext)
            or tenant_ctx.tenant_slug != tenant_slug
        ):
            raise Tenant.DoesNotExist
        return Tenant.objects.get(id=tenant_ctx.tenant_id, slug=tenant_slug)


def _remember_polar_sandbox(tenant_slug: str, is_sandbox: bool) -> None:
    """PG-325: the only place that learns whether a Polar token is a sandbox
    token is this probe. The webhook adapter reads the answer from the
    connection, so sandbox purchases can be marked as tests."""
    from payglue_backend.webhooks.models import IntegrationConfig

    config = IntegrationConfig.objects.filter(tenant_slug=tenant_slug, provider_key="polar").first()
    if config is None:
        return
    metadata = dict(config.metadata) if isinstance(config.metadata, dict) else {}
    if metadata.get("sandbox") is is_sandbox:
        return
    metadata["sandbox"] = is_sandbox
    config.metadata = metadata
    config.save(update_fields=["metadata", "updated_at"])


class PolarProductsView(_PolarBaseMixin, APIView):
    """Returns the tenant's own Polar products using their stored access_token."""

    def get(self, request: Request, tenant_slug: str) -> Response:
        try:
            self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        from payglue_backend.authn.polar_access import _get, PolarAccessError, POLAR_API_BASE, POLAR_SANDBOX_API_BASE
        from payglue_backend.webhooks.wiring import get_credential_provider
        from payglue_backend.core.models import TenantContext
        from payglue_backend.core.errors import MissingCredentialsError

        try:
            creds = get_credential_provider().get_credentials(
                TenantContext(tenant_slug=tenant_slug), "polar"
            )
        except MissingCredentialsError:
            return Response({"products": [], "has_token": False})

        access_token = creds.get("access_token", "")
        if not access_token:
            return Response({"products": [], "has_token": False})

        def _fetch_products(base_url: str) -> list:
            from payglue_backend.authn.polar_access import _post
            data = _get(f"{base_url}/v1/products?limit=100&is_archived=false", access_token)
            raw_products = [p for p in data.get("items", []) if p.get("id") and p.get("name")]
            products = []
            for p in raw_products:
                prices = p.get("prices") or []
                active_prices = [pr for pr in prices if not pr.get("is_archived")]
                price_id = active_prices[0].get("id") if active_prices else None
                products.append({"id": p.get("id"), "name": p.get("name"), "_price_id": price_id})
            # Fetch existing checkout links, map product_id -> url
            try:
                links_data = _get(f"{base_url}/v1/checkout-links?limit=100", access_token)
                links_by_product: dict = {}
                for link in links_data.get("items", []):
                    pid = link.get("product_id")
                    url = link.get("url")
                    if pid and url and pid not in links_by_product:
                        links_by_product[pid] = url
            except Exception as e:
                logger.warning("polar: failed to fetch checkout-links: %s", e)
                links_by_product = {}
            # For products without a checkout link, create one
            for product in products:
                pid = product["id"]
                if pid in links_by_product:
                    product["checkout_url"] = links_by_product[pid]
                else:
                    try:
                        body = {"product_price_id": product["_price_id"]} if product.get("_price_id") else {"product_id": pid}
                        body["payment_processor"] = "stripe"
                        link = _post(f"{base_url}/v1/checkout-links", access_token, body)
                        product["checkout_url"] = link.get("url")
                    except Exception as e:
                        logger.warning("polar: failed to create checkout link for product %s: %s", pid, e)
                        product["checkout_url"] = None
            for p in products:
                p.pop("_price_id", None)
            return products

        # Try production first; fall back to sandbox (token is environment-specific).
        # TODO: remove sandbox fallback before going live — real customers use production tokens only.
        is_sandbox = False
        try:
            products = _fetch_products(POLAR_API_BASE)
        except PolarAccessError:
            try:
                products = _fetch_products(POLAR_SANDBOX_API_BASE)
                is_sandbox = True
            except PolarAccessError:
                return Response({"products": [], "has_token": True, "error": "Polar API call failed. Check your access token and its scopes (needs products:read)."})

        _remember_polar_sandbox(tenant_slug, is_sandbox)
        return Response({"products": products, "has_token": True, "sandbox": is_sandbox})


class PayPalProductsView(_PolarBaseMixin, APIView):
    """Returns the tenant's PayPal subscription plans using their stored client_id + client_secret."""

    def get(self, request: Request, tenant_slug: str) -> Response:
        try:
            self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        from payglue_backend.webhooks.wiring import get_credential_provider
        from payglue_backend.core.errors import MissingCredentialsError
        import urllib.request
        import urllib.error
        import json as _json
        import base64

        try:
            creds = get_credential_provider().get_credentials(
                TenantContext(tenant_slug=tenant_slug), "paypal"
            )
        except MissingCredentialsError:
            return Response({"products": [], "has_token": False})

        client_id = creds.get("client_id", "")
        client_secret = creds.get("client_secret", "")
        if not client_id or not client_secret:
            return Response({"products": [], "has_token": False})

        sandbox = creds.get("sandbox", "") in ("true", "1", True)
        base_url = "https://api-m.sandbox.paypal.com" if sandbox else "https://api-m.paypal.com"

        credentials_b64 = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode()
        token_req = urllib.request.Request(
            f"{base_url}/v1/oauth2/token",
            data=b"grant_type=client_credentials",
            headers={
                "Authorization": f"Basic {credentials_b64}",
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(token_req, timeout=10) as resp:
                token_data = _json.loads(resp.read())
        except Exception as exc:
            logger.warning("paypal: OAuth token failed: %s", exc)
            return Response({"products": [], "has_token": True, "error": "PayPal OAuth failed. Check your Client ID and Secret."})

        access_token = token_data.get("access_token")
        if not access_token:
            return Response({"products": [], "has_token": True, "error": "PayPal OAuth returned no access token."})

        plans_req = urllib.request.Request(
            f"{base_url}/v1/billing/plans?page_size=20&status=ACTIVE",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(plans_req, timeout=10) as resp:
                plans_data = _json.loads(resp.read())
        except urllib.error.HTTPError as exc:
            logger.warning("paypal: plans fetch failed: HTTP %s", exc.code)
            return Response({"products": [], "has_token": True, "error": f"PayPal API error: HTTP {exc.code}"})
        except Exception as exc:
            logger.warning("paypal: plans fetch failed: %s", exc)
            return Response({"products": [], "has_token": True, "error": "PayPal API call failed."})

        # PayPal has no hosted checkout per plan, but every plan has a fixed
        # subscribe link: the one its dashboard offers as "Share link". It used
        # to be left empty here with the docs asking for it to be pasted by
        # hand, and a paywall saved without it showed no button at all.
        subscribe_base = (
            "https://www.sandbox.paypal.com" if sandbox else "https://www.paypal.com"
        ) + "/webapps/billing/plans/subscribe?plan_id="
        products = []
        for plan in plans_data.get("plans", []):
            plan_id = plan.get("id", "")
            name = plan.get("name", plan_id)
            products.append({"id": plan_id, "name": name, "checkout_url": subscribe_base + plan_id if plan_id else ""})

        products.sort(key=lambda p: p["name"])
        return Response({"products": products, "has_token": True})


class GumroadProductsView(_PolarBaseMixin, APIView):
    """Returns the tenant's Gumroad products using their stored access_token."""

    def get(self, request: Request, tenant_slug: str) -> Response:
        try:
            self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        from payglue_backend.webhooks.wiring import get_credential_provider
        from payglue_backend.core.errors import MissingCredentialsError
        import urllib.request
        import urllib.error
        import json as _json
        from urllib.parse import quote

        try:
            creds = get_credential_provider().get_credentials(
                TenantContext(tenant_slug=tenant_slug), "gumroad"
            )
        except MissingCredentialsError:
            return Response({"products": [], "has_token": False})

        access_token = creds.get("access_token", "")
        if not access_token:
            return Response({"products": [], "has_token": False})

        req = urllib.request.Request(
            f"https://api.gumroad.com/v2/products?access_token={quote(access_token)}",
            headers={"Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = _json.loads(resp.read())
        except urllib.error.HTTPError as exc:
            logger.warning("gumroad: products fetch failed: HTTP %s", exc.code)
            return Response({"products": [], "has_token": True, "error": f"Gumroad API error: HTTP {exc.code}"})
        except Exception as exc:
            logger.warning("gumroad: products fetch failed: %s", exc)
            return Response({"products": [], "has_token": True, "error": "Gumroad API call failed. Check your access token."})

        if not data.get("success"):
            return Response({"products": [], "has_token": True, "error": "Gumroad API call failed. Check your access token."})

        products = [
            {
                "id": str(item.get("id", "")),
                "name": item.get("name", ""),
                "checkout_url": item.get("short_url", ""),
            }
            for item in data.get("products", [])
        ]
        products.sort(key=lambda p: p["name"])
        return Response({"products": products, "has_token": True})


class PaddleProductsView(_PolarBaseMixin, APIView):
    """Returns the tenant's Paddle products using their stored api_key."""

    def get(self, request: Request, tenant_slug: str) -> Response:
        try:
            self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        from payglue_backend.webhooks.wiring import get_credential_provider
        from payglue_backend.core.errors import MissingCredentialsError
        import urllib.request
        import urllib.error
        import json as _json

        try:
            creds = get_credential_provider().get_credentials(
                TenantContext(tenant_slug=tenant_slug), "paddle"
            )
        except MissingCredentialsError:
            return Response({"products": [], "has_token": False})

        api_key = creds.get("api_key", "")
        if not api_key:
            return Response({"products": [], "has_token": False})

        sandbox = creds.get("sandbox", "") in ("true", "1", True)
        base_url = "https://sandbox-api.paddle.com" if sandbox else "https://api.paddle.com"

        req = urllib.request.Request(
            f"{base_url}/products?status=active&per_page=100",
            headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = _json.loads(resp.read())
        except urllib.error.HTTPError as exc:
            logger.warning("paddle: products fetch failed: HTTP %s", exc.code)
            return Response({"products": [], "has_token": True, "error": f"Paddle API error: HTTP {exc.code}"})
        except Exception as exc:
            logger.warning("paddle: products fetch failed: %s", exc)
            return Response({"products": [], "has_token": True, "error": "Paddle API call failed. Check your API key."})

        products = [
            {
                "id": item.get("id", ""),
                "name": item.get("name", ""),
                # Paddle Billing has no static per-product checkout link --
                # checkout is driven client-side (Paddle.js overlay) from a
                # price id. Same manual-entry pattern as PayPal.
                "checkout_url": "",
            }
            for item in data.get("data", [])
        ]
        products.sort(key=lambda p: p["name"])
        return Response({"products": products, "has_token": True})


class CreemProductsView(_PolarBaseMixin, APIView):
    """Returns the tenant's Creem products using their stored api_key."""

    def get(self, request: Request, tenant_slug: str) -> Response:
        try:
            self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        from payglue_backend.webhooks.wiring import get_credential_provider
        from payglue_backend.core.errors import MissingCredentialsError
        from payglue_backend.webhooks.adapters.creem import _read_error_body, creem_get_any_mode
        import urllib.error

        try:
            creds = get_credential_provider().get_credentials(
                TenantContext(tenant_slug=tenant_slug), "creem"
            )
        except MissingCredentialsError:
            return Response({"products": [], "has_token": False})

        api_key = creds.get("api_key", "")
        if not api_key:
            return Response({"products": [], "has_token": False})

        try:
            data = creem_get_any_mode("/v1/products/search", api_key)
        except urllib.error.HTTPError as exc:
            detail = _read_error_body(exc)
            logger.warning("creem: products fetch failed: HTTP %s %s", exc.code, detail)
            error_message = f"Creem API error: HTTP {exc.code}."
            if detail:
                error_message += f" {detail}"
            return Response({"products": [], "has_token": True, "error": error_message})
        except Exception as exc:
            logger.warning("creem: products fetch failed: %s", exc)
            return Response({"products": [], "has_token": True, "error": "Creem API call failed. Check your API key."})

        # Verified against docs.creem.io/api-reference/endpoint/search-products
        # (PG-143): response is {"items": [...], "pagination": {...}}, each
        # item has a static "product_url" checkout link -- no per-session
        # checkout creation needed, unlike Paddle/PayPal.
        items = data if isinstance(data, list) else (data.get("items") or data.get("data") or [])
        products = [
            {
                "id": item.get("id", ""),
                "name": item.get("name", ""),
                "checkout_url": item.get("product_url", ""),
            }
            for item in items
            if isinstance(item, dict)
        ]
        products.sort(key=lambda p: p["name"])
        return Response({"products": products, "has_token": True})


class DodoProductsView(_PolarBaseMixin, APIView):
    """Returns the tenant's Dodo Payments products using their stored api_key.

    The key decides the environment (test or live), see
    webhooks/adapters/dodo.py. Each product gets Dodo's static checkout
    link, `checkout.dodopayments.com/buy/<product_id>`, with the `test.`
    subdomain for test-mode keys.
    """

    def get(self, request: Request, tenant_slug: str) -> Response:
        try:
            self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        from payglue_backend.webhooks.wiring import get_credential_provider
        from payglue_backend.core.errors import MissingCredentialsError
        from payglue_backend.webhooks.adapters.dodo import dodo_get, dodo_key_mode, TEST_BASE, LIVE_BASE
        import urllib.error

        try:
            creds = get_credential_provider().get_credentials(
                TenantContext(tenant_slug=tenant_slug), "dodo"
            )
        except MissingCredentialsError:
            return Response({"products": [], "has_token": False})

        api_key = creds.get("api_key", "")
        if not api_key:
            return Response({"products": [], "has_token": False})

        try:
            mode = dodo_key_mode(api_key)
            data = dodo_get("/products?page_size=100", api_key, TEST_BASE if mode == "test" else LIVE_BASE)
        except urllib.error.HTTPError as exc:
            logger.warning("dodo: products fetch failed: HTTP %s", exc.code)
            return Response({"products": [], "has_token": True, "error": f"Dodo API error: HTTP {exc.code}."})
        except Exception as exc:
            logger.warning("dodo: products fetch failed: %s", exc)
            return Response({"products": [], "has_token": True, "error": "Dodo API call failed. Check your API key."})

        checkout = "https://test.checkout.dodopayments.com" if mode == "test" else "https://checkout.dodopayments.com"
        items = data if isinstance(data, list) else (data.get("items") or [])
        products = [
            {
                "id": item.get("product_id", ""),
                "name": item.get("name") or item.get("product_id", ""),
                "checkout_url": f"{checkout}/buy/{item.get('product_id', '')}?quantity=1",
            }
            for item in items
            if isinstance(item, dict) and item.get("product_id")
        ]
        products.sort(key=lambda p: p["name"])
        return Response({"products": products, "has_token": True})


class Digistore24ProductsView(_PolarBaseMixin, APIView):
    """Returns the tenant's Digistore24 products using their stored api_key.

    The checkout link is the product's public order form,
    `orderform_customer_url`. The preview link Digistore24 also returns
    carries a Testpay token for the account and is never passed on.
    Inactive and deleted products are left out.
    """

    def get(self, request: Request, tenant_slug: str) -> Response:
        try:
            self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        from payglue_backend.webhooks.wiring import get_credential_provider
        from payglue_backend.core.errors import MissingCredentialsError
        from payglue_backend.webhooks.adapters.digistore24 import clean_api_key, ds24_call

        try:
            creds = get_credential_provider().get_credentials(
                TenantContext(tenant_slug=tenant_slug), "digistore24"
            )
        except MissingCredentialsError:
            return Response({"products": [], "has_token": False})

        api_key = clean_api_key(creds.get("api_key", ""))
        if not api_key:
            return Response({"products": [], "has_token": False})

        try:
            data = ds24_call("listProducts", api_key)
        except Exception as exc:
            logger.warning("digistore24: products fetch failed: %s", exc)
            return Response(
                {"products": [], "has_token": True, "error": "Digistore24 API call failed. Check your API key."}
            )

        items = data.get("products") if isinstance(data.get("products"), list) else []
        products = [
            {
                "id": str(item.get("id", "")),
                "name": item.get("name") or str(item.get("id", "")),
                "checkout_url": item.get("orderform_customer_url")
                or f"https://www.digistore24.com/product/{item.get('id', '')}",
            }
            for item in items
            if isinstance(item, dict)
            and item.get("id")
            and item.get("is_active", "Y") == "Y"
            and item.get("is_deleted", "N") != "Y"
        ]
        products.sort(key=lambda p: p["name"])
        return Response({"products": products, "has_token": True})


class PatreonProductsView(_PolarBaseMixin, APIView):
    """PG-123: returns the tenant's Patreon tiers (as "products" for the
    shared mapping picker) using their stored Creator's Access Token.

    Patreon has no per-tier checkout link -- patrons join via the campaign
    page, not a product URL -- so checkout_url is always empty, same as
    Paddle/PayPal.
    """

    def get(self, request: Request, tenant_slug: str) -> Response:
        try:
            self._require_tenant_context(request, tenant_slug)
        except Tenant.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        from payglue_backend.webhooks.wiring import get_credential_provider
        from payglue_backend.core.errors import MissingCredentialsError
        import urllib.request
        import urllib.error
        import json as _json

        try:
            creds = get_credential_provider().get_credentials(
                TenantContext(tenant_slug=tenant_slug), "patreon"
            )
        except MissingCredentialsError:
            return Response({"products": [], "has_token": False})

        access_token = creds.get("access_token", "")
        if not access_token:
            return Response({"products": [], "has_token": False})

        # One call returns the creator's campaign(s) with their tiers embedded
        # in JSON:API `included`. amount_cents lets us label a tier with its
        # price so mappings are easy to tell apart.
        req = urllib.request.Request(
            "https://www.patreon.com/api/oauth2/v2/campaigns"
            "?include=tiers&fields%5Btier%5D=title,amount_cents",
            headers={"Authorization": f"Bearer {access_token}", "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = _json.loads(resp.read())
        except urllib.error.HTTPError as exc:
            logger.warning("patreon: tiers fetch failed: HTTP %s", exc.code)
            return Response({"products": [], "has_token": True, "error": f"Patreon API error: HTTP {exc.code}"})
        except Exception as exc:
            logger.warning("patreon: tiers fetch failed: %s", exc)
            return Response({"products": [], "has_token": True, "error": "Patreon API call failed. Check your access token."})

        included = data.get("included") if isinstance(data, dict) else None
        products = []
        for item in included or []:
            if not isinstance(item, dict) or item.get("type") != "tier":
                continue
            attrs = item.get("attributes") or {}
            title = attrs.get("title") or "Untitled tier"
            amount_cents = attrs.get("amount_cents")
            name = title
            if isinstance(amount_cents, int):
                name = f"{title} (${amount_cents / 100:.2f})"
            products.append({"id": str(item.get("id", "")), "name": name, "checkout_url": ""})
        products.sort(key=lambda p: p["name"])
        return Response({"products": products, "has_token": True})


