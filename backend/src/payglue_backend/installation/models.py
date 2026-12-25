# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""What belongs to the installation as a whole, not to one publication."""
import uuid

from django.db import models


def _random_id() -> str:
    return uuid.uuid4().hex


class Installation(models.Model):
    """One row, created the first time it is needed."""

    class LicenceState(models.TextChoices):
        NONE = "", "No licence"
        ACTIVE = "active", "Active"
        EXPIRED = "expired", "End date reached"
        DISABLED = "disabled", "Switched off"
        RELEASED = "released", "In use on another installation"

    # Random. It says nothing about who runs this or where, and it only leaves
    # the server together with a licence.
    installation_id = models.CharField(max_length=32, default=_random_id, editable=False)

    licence_state = models.CharField(
        max_length=16, choices=LicenceState.choices, default=LicenceState.NONE, blank=True
    )
    licence_key_enc = models.TextField(blank=True, default="")
    licence_instance_id = models.CharField(max_length=128, blank=True, default="")
    licence_plan = models.CharField(max_length=16, blank=True, default="")
    licence_billing = models.CharField(max_length=16, blank=True, default="")
    licence_expires_at = models.DateTimeField(null=True, blank=True)
    licence_checked_at = models.DateTimeField(null=True, blank=True)
    # The purchase the licence came from. Empty for a key entered by hand.
    licence_checkout_id = models.CharField(max_length=128, blank=True, default="")

    update_check_enabled = models.BooleanField(default=True)
    releases = models.JSONField(default=list, blank=True)
    releases_checked_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def load(cls) -> "Installation":
        return cls.objects.get_or_create(pk=1)[0]
