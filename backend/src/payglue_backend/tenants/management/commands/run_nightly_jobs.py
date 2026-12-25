# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The nightly maintenance as one command.

Each job runs on its own; a job that fails is logged with its traceback and
the next one still runs. The exit code is non-zero if any job failed, so the
scheduler still shows the run as red.

    python manage.py run_nightly_jobs
    python manage.py run_nightly_jobs --dry-run   (passed on to jobs that take it)
"""
import traceback

from django.core.management import call_command, get_commands
from django.core.management.base import BaseCommand

# name, takes --dry-run
JOBS: list[tuple[str, bool]] = [
    ("end_paid_periods", True),
    ("purge_expired_logs", False),
    ("send_delivery_alerts", False),
    ("purge_test_members", False),
]


class Command(BaseCommand):
    help = "Run every nightly maintenance job in order, each isolated from the others."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Passed to the jobs that support it.")

    def handle(self, *args, **options):
        failed: list[str] = []
        installed = get_commands()
        for name, takes_dry_run in JOBS:
            if name not in installed:
                # Not every installation ships every job. Not having one is
                # not a failure of the night.
                self.stdout.write(f"== {name}: not installed, skipped")
                continue
            self.stdout.write(f"== {name}")
            kwargs = {"dry_run": True} if (options["dry_run"] and takes_dry_run) else {}
            try:
                call_command(name, stdout=self.stdout, stderr=self.stderr, **kwargs)
            except Exception:  # noqa: BLE001, the point is to keep going
                failed.append(name)
                self.stderr.write(f"{name} failed:\n{traceback.format_exc()}")
        if failed:
            raise SystemExit(f"nightly jobs failed: {', '.join(failed)}")
        self.stdout.write("nightly jobs done")
