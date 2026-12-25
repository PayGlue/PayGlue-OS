# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
import pytest


@pytest.fixture(autouse=True)
def _nothing_saved(monkeypatch) -> None:
    """Unit tests have no database, so there is nothing saved in the dashboard
    either and the environment decides."""
    monkeypatch.setattr("payglue_backend.installation.config.stored", lambda: None)
