# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
import logging
import os

from celery import Celery
from celery.schedules import crontab
from celery.signals import worker_ready


os.environ.setdefault("DJANGO_SETTINGS_MODULE", "payglue_backend.config.settings")

app = Celery("payglue_backend")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# Runs only where a worker is started with --beat, and only one worker may be.
# The compose file does that. Whoever has a scheduler of their own starts
# `manage.py run_nightly_jobs` from there instead. Times are UTC.
app.conf.beat_schedule = {
    "nightly-jobs": {"task": "installation.nightly_jobs", "schedule": crontab(hour=2, minute=30)},
    "daily-summary": {"task": "installation.daily_summary", "schedule": crontab(hour=6, minute=0)},
}


@worker_ready.connect
def _warn_when_the_worker_cannot_send_mail(**_kwargs) -> None:
    """PG-326. The worker sends the delivery alert, so it needs the mail
    settings the web process has. Where the two run as separate services, the
    settings can be present on one and missing on the other, and nothing fails
    loudly, because the alert is best effort by design. This does not stop the
    worker, a purchase must still reach Ghost without a mail key, but it puts
    one unmissable line at the top of every start log.
    """
    from payglue_backend.core.public_urls import app_base
    from payglue_backend.installation import mail

    try:
        missing = []
        if not mail.sends():
            missing.append("a mail service")
        elif "localhost" in mail.sender():
            missing.append("a sender address")
        if not app_base():
            missing.append("the address of the dashboard")
    except Exception:
        # The worker may come up before the database is migrated.
        logging.getLogger(__name__).exception("could not read the mail settings")
        return
    if missing:
        logging.getLogger(__name__).error(
            "worker cannot send mail properly, missing: %s. Set it up under "
            "Settings, System. Delivery alerts stay pending until then.",
            ", ".join(missing),
        )
