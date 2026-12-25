# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("webhooks", "0029_restore_credential_ref"),
    ]

    operations = [
        migrations.CreateModel(
            name="AccessSource",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("tenant_slug", models.CharField(max_length=64)),
                ("provider", models.CharField(max_length=64)),
                ("source_id", models.CharField(max_length=255)),
                ("member_key", models.CharField(max_length=64)),
                ("external_product_id", models.CharField(max_length=255)),
                ("entitlement_key", models.CharField(max_length=255)),
                ("is_test", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("ended_at", models.DateTimeField(blank=True, null=True)),
                ("granted_by_event", models.CharField(blank=True, default="", max_length=255)),
                ("ended_by_event", models.CharField(blank=True, default="", max_length=255)),
            ],
            options={
                "indexes": [models.Index(fields=["tenant_slug", "member_key"], name="access_source_member_idx")],
                "constraints": [models.UniqueConstraint(fields=("tenant_slug", "provider", "source_id", "member_key", "external_product_id"), name="uniq_access_source")],
            },
        ),
    ]
