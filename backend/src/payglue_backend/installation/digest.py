# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The daily summary for whoever runs the installation.

One mail about all publications: what was delivered in the last 24 hours, what
needs a person, and a licence that has just ended. The owner of a publication
hears about a failing connection right away, from the worker. This is the view
over the whole installation.
"""
import logging
from datetime import timedelta

from django.db.models import Count, Q
from django.utils import timezone

from payglue_backend.authn.lifecycle_emails import _SIGN_OFF, _send_branded
from payglue_backend.core.public_urls import app_url
from payglue_backend.installation import config, licence
from payglue_backend.installation.models import Installation
from payglue_backend.webhooks import delivery_state
from payglue_backend.webhooks.models import WebhookInboundEvent

logger = logging.getLogger(__name__)

_Digest = Installation.Digest


def send() -> bool:
    """Whether a mail went out."""
    recipient = config.notice_email()
    row = Installation.load()
    if not recipient or row.digest == _Digest.OFF:
        return False

    now = timezone.now()
    since = now - timedelta(days=1)
    had_licence = licence.is_active(row)
    licence.refresh(row)
    licence_ended = had_licence and not licence.is_active(row)

    publications = (
        WebhookInboundEvent.objects.filter(created_at__gt=since)
        .values("tenant_slug")
        .annotate(
            delivered=Count("id", filter=delivery_state.state_q(delivery_state.DELIVERED, now)),
            waiting=Count("id", filter=delivery_state.state_q(delivery_state.NEEDS_YOU, now)),
        )
        .filter(Q(delivered__gt=0) | Q(waiting__gt=0))
        .order_by("-waiting", "tenant_slug")
    )
    waiting = sum(p["waiting"] for p in publications)
    if row.digest == _Digest.PROBLEMS and not waiting and not licence_ended:
        return False

    lines = []
    for p in publications:
        line = f"- **{p['tenant_slug']}**: {p['delivered']} delivered"
        if p["waiting"]:
            line += f", {p['waiting']} waiting for you."
            link = app_url(f"/t/{p['tenant_slug']}/events")
            line += f" [Open the event log]({link})" if link else ""
        lines.append(line)

    body = "Hi,\n\nthe last 24 hours on your PayGlue OS installation:\n\n"
    body += "\n".join(lines) if lines else "No purchases or changes came in."
    if licence_ended:
        body += (
            "\n\nYour licence has ended. Every publication keeps running, you only cannot add "
            "another one. " + app_url("/editions")
        )
    body += "\n\nYou can change or turn off this mail under Settings, System.\n\n" + _SIGN_OFF
    if waiting:
        subject = "PayGlue OS: 1 delivery needs you" if waiting == 1 else f"PayGlue OS: {waiting} deliveries need you"
    elif licence_ended:
        subject = "PayGlue OS: your licence has ended"
    else:
        subject = "PayGlue OS: everything was delivered"
    _send_branded(subject, body, [recipient])
    return True
