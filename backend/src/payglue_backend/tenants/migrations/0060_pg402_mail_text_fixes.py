"""PG-402 item 22: text fixes in four seeded lifecycle mail templates.

Only the seeded wording is replaced. A template someone already rewrote in the
console mail editor no longer contains that wording and is left as it is.

- onboarding_welcome: the provider list named Lemon Squeezy (removed 18 Nov)
  and missed newer providers. Step 2 now names no providers, so it never goes
  stale again.
- downgrade: the subject greeted the address ("..., $email"), and the body used
  a double hyphen.
- cancellation_reminder_15d, owner_transfer_requested: a double hyphen each.
"""

import re

from django.db import migrations

_WELCOME_STEP_2 = re.compile(
    r"^2\. Connect a payment provider: same menu, pick the one you use \([^)\n]*\)$",
    re.MULTILINE,
)
WELCOME_STEP_2_NEW = "2. Connect your payment provider: same menu, pick the one you sell with"

DOWNGRADE_SUBJECT_OLD = "Sorry to see you downgrade, $email"
DOWNGRADE_SUBJECT_NEW = "Sorry to see you downgrade"

BODY_REPLACEMENTS = {
    "downgrade": [
        ("let us know -- we read every one.", "let us know, we read every one."),
    ],
    "cancellation_reminder_15d": [
        (
            "just resubscribe from your dashboard -- no data has been lost yet.",
            "just resubscribe from your dashboard. No data has been lost yet.",
        ),
    ],
    "owner_transfer_requested": [
        (
            "Your billing stays with you -- after you confirm, you become the billing admin.",
            "Your billing stays with you. After you confirm, you become the billing admin.",
        ),
    ],
}


def forwards(apps, schema_editor):
    Template = apps.get_model("tenants", "LifecycleEmailTemplate")

    for template in Template.objects.filter(trigger="onboarding_welcome"):
        body = _WELCOME_STEP_2.sub(WELCOME_STEP_2_NEW, template.body)
        if body != template.body:
            template.body = body
            template.save(update_fields=["body", "updated_at"])

    for template in Template.objects.filter(trigger="downgrade", subject=DOWNGRADE_SUBJECT_OLD):
        template.subject = DOWNGRADE_SUBJECT_NEW
        template.save(update_fields=["subject", "updated_at"])

    for trigger, pairs in BODY_REPLACEMENTS.items():
        for template in Template.objects.filter(trigger=trigger):
            body = template.body
            for old, new in pairs:
                body = body.replace(old, new)
            if body != template.body:
                template.body = body
                template.save(update_fields=["body", "updated_at"])


class Migration(migrations.Migration):
    dependencies = [
        ("tenants", "0059_integration_disconnected_audit_event"),
    ]

    operations = [
        migrations.RunPython(forwards, migrations.RunPython.noop),
    ]
