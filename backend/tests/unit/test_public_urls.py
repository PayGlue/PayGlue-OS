"""Public addresses come from configuration, never from a literal (PG-238).

The failure this guards against was not subtle: a self-hosted install put our
dashboard in its own customers' emails and accepted only our hosts as a checkout
return target, so its own checkout could never complete.

The rule these tests pin is that an unconfigured install produces *nothing*
rather than something belonging to us. An empty link can be left out. A link to
the wrong company cannot be taken back.
"""

import pytest
from django.test import override_settings

from payglue_backend.core.public_urls import api_base, app_base, app_host, app_url

CONFIGURED = "https://payglue.selfhosted.example"


class TestUnconfigured:
    @override_settings(PUBLIC_APP_BASE_URL="", PUBLIC_API_BASE_URL="")
    def test_everything_is_empty_rather_than_ours(self) -> None:
        assert app_base() == ""
        assert api_base() == ""
        assert app_host() == ""
        assert app_url("/t/acme/team") == ""


class TestConfigured:
    @override_settings(PUBLIC_APP_BASE_URL=CONFIGURED)
    def test_builds_absolute_dashboard_links(self) -> None:
        assert app_url("/t/acme/team") == f"{CONFIGURED}/t/acme/team"
        assert app_url("t/acme/team") == f"{CONFIGURED}/t/acme/team"
        assert app_url() == CONFIGURED

    @override_settings(PUBLIC_APP_BASE_URL=CONFIGURED + "/")
    def test_a_trailing_slash_does_not_double_up(self) -> None:
        # Whoever pastes the value in will sooner or later paste it with a
        # slash, and //t/acme is a 404.
        assert app_url("/t/acme") == f"{CONFIGURED}/t/acme"
        assert "//t/" not in app_url("/t/acme")

    @override_settings(PUBLIC_APP_BASE_URL="https://dash.example.com:8443")
    def test_host_ignores_scheme_and_port(self) -> None:
        assert app_host() == "dash.example.com"


@pytest.mark.parametrize("value", ["", "   "])
@override_settings(PUBLIC_APP_BASE_URL="")
def test_blank_configuration_is_treated_as_unset(value: str) -> None:
    with override_settings(PUBLIC_APP_BASE_URL=value):
        assert app_url("/x") == ""
