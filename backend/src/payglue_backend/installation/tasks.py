# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""What runs by itself. The times are in config/celery.py."""
from celery import shared_task
from django.core.management import call_command

from payglue_backend.installation import digest


@shared_task(name="installation.nightly_jobs")
def nightly_jobs() -> None:
    try:
        call_command("run_nightly_jobs")
    except SystemExit as exc:
        # An exit code for a scheduler outside. In here it would stop the worker.
        raise RuntimeError(str(exc)) from exc


@shared_task(name="installation.daily_summary")
def daily_summary() -> None:
    digest.send()
