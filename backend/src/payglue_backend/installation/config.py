# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""What was entered in the setup or under Settings, System, before the environment.

The saved value wins because the environment is never really empty: the compose
file fills in localhost and a mail service. Everything here is read when it is
needed, so the worker and the scheduled jobs see a change without a restart.
"""
from django.conf import settings

from payglue_backend.installation.models import Installation


def stored() -> Installation | None:
    return Installation.objects.filter(pk=1).first()


def address() -> str:
    """Where the dashboard is, without a trailing slash. Empty when unknown."""
    row = stored()
    saved = row.address if row else ""
    return (saved or getattr(settings, "PUBLIC_APP_BASE_URL", "") or "").strip().rstrip("/")


def mode() -> str:
    """"local", "server", or empty when nobody said."""
    row = stored()
    return (row.mode if row else "") or settings.INSTALLATION_MODE


def notice_email() -> str:
    """Who hears about problems of the installation itself."""
    row = stored()
    return (row.notice_email if row else "") or getattr(settings, "INTERNAL_ADMIN_EMAIL", "")
