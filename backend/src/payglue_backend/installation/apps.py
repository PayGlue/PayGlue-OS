# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
from django.apps import AppConfig


class InstallationConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "payglue_backend.installation"
