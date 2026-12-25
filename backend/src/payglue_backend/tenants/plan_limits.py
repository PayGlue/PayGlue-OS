# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""How many publications this installation may run.

That is the only limit there is. Inside a publication nothing is counted:
payment providers, paywalls, buttons, pricing tables and team members are
unlimited.

Publications that already exist are never touched. The limit is only read when
one more is created, so an installation that is over it keeps running as it is.
"""
from payglue_backend.core.errors import PlanLimitExceededError
from payglue_backend.tenants.models import Tenant

FREE_PUBLICATION_LIMIT = 3


def publication_limit() -> int | None:
    """Publications this installation may have, or None for any number."""
    return FREE_PUBLICATION_LIMIT


def check_new_tenant_limit() -> None:
    """Raise PlanLimitExceededError if one more publication is one too many.

    Counted across the installation, not per person: the licence belongs to
    the installation.
    """
    limit = publication_limit()
    if limit is not None and Tenant.objects.count() >= limit:
        raise PlanLimitExceededError("publications", limit)


def check_resource_limit(tenant: Tenant, resource: str) -> None:
    """Called before anything is added to a publication. Nothing is limited."""
    del tenant, resource
