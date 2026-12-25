# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The address a Ghost name leads to decides, not the name.

These tests open real connections to a small server on this machine. It stands
for something in PayGlue's own network: whatever is refused must not even have
been connected to.
"""

import socket
import ssl
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib import error

import pytest

from payglue_backend.core import ghost_http
from payglue_backend.core.errors import (
    CmsApplyEntitlementError,
    GhostAddressNotAllowedError,
    MissingCredentialsError,
)
from payglue_backend.core.ghost_http import check_ghost_host, ghost_opener
from payglue_backend.core.models import TenantContext
from payglue_backend.webhooks.adapters.ghost import GhostCmsAdapter, UrllibHttpApiClient
from payglue_backend.webhooks.views import _UnsafeSiteURL, _fetch_site_root


class _Server:
    def __init__(self) -> None:
        self.connections = 0
        self.requests: list[tuple[str, str]] = []
        self.location = ""
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self) -> None:
                outer.requests.append((self.headers["Host"], self.path))
                self.send_response(302 if outer.location else 200)
                if outer.location:
                    self.send_header("Location", outer.location)
                self.end_headers()
                self.wfile.write(b"{}")

            def log_message(self, *args) -> None:
                pass

        class Counting(HTTPServer):
            def get_request(self):
                outer.connections += 1
                return super().get_request()

        self._http = Counting(("127.0.0.1", 0), Handler)
        self.port = self._http.server_port
        threading.Thread(target=self._http.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()

    def close(self) -> None:
        self._http.shutdown()
        self._http.server_close()


@pytest.fixture
def server():
    running = _Server()
    yield running
    running.close()


@pytest.fixture
def names(monkeypatch):
    """Which addresses a name has. Counts the lookups by name."""
    table: dict[str, list[str]] = {}
    lookups: list[str] = []
    real = socket.getaddrinfo

    def lookup(host, port, *args, **kwargs):
        if host not in table:
            return real(host, port, *args, **kwargs)
        lookups.append(host)
        return [
            (socket.AF_INET6 if ":" in ip else socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port))
            for ip in table[host]
        ]

    monkeypatch.setattr(socket, "getaddrinfo", lookup)
    return table, lookups


@pytest.fixture
def private_hosts(monkeypatch):
    def allow(*hosts: str) -> None:
        monkeypatch.setenv("GHOST_PRIVATE_HOSTS", ", ".join(hosts))

    allow()
    return allow


@pytest.mark.parametrize(
    "address",
    [
        "127.0.0.1", "10.0.0.5", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1",
        "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "fd12::1", "fe80::1", "ff02::1",
        "::ffff:127.0.0.1", "::ffff:10.0.0.5", "2002:7f00:1::", "64:ff9b::7f00:1",
    ],
)
def test_a_name_that_leads_to_the_inside_is_not_connected_to(address, names, private_hosts, monkeypatch) -> None:
    names[0]["blog.example.com"] = [address]
    opened: list[object] = []
    monkeypatch.setattr(socket, "create_connection", lambda *args, **kwargs: opened.append(args))

    with pytest.raises(GhostAddressNotAllowedError) as refused:
        UrllibHttpApiClient().get("https://blog.example.com/ghost/api/admin/site/", headers={})

    assert "blog.example.com" in str(refused.value)
    assert opened == []


@pytest.mark.parametrize("address", ["1.1.1.1", "2606:4700:4700::1111", "::ffff:1.1.1.1", "64:ff9b::101:101"])
def test_public_addresses_are_public(address) -> None:
    assert ghost_http._is_public(address)


def test_nothing_reaches_a_service_behind_an_innocent_name(server, names, private_hosts) -> None:
    names[0]["blog.example.com"] = ["127.0.0.1"]
    client = UrllibHttpApiClient()
    url = f"http://blog.example.com:{server.port}/"

    for call in (
        lambda: client.get(url, headers={}),
        lambda: client.delete(url, headers={}),
        lambda: client.post(url, json_body={}, headers={}),
        lambda: client.put(url, json_body={}, headers={}),
    ):
        with pytest.raises(GhostAddressNotAllowedError):
            call()

    assert server.connections == 0


@pytest.mark.parametrize("host", ["127.1", "2130706433", "0x7f000001"])
def test_other_spellings_of_a_local_address_are_refused(host, server, private_hosts) -> None:
    with pytest.raises((GhostAddressNotAllowedError, error.URLError)):
        UrllibHttpApiClient().get(f"http://{host}:{server.port}/", headers={})

    assert server.connections == 0


def test_the_checked_address_is_the_one_connected_to(names, private_hosts, monkeypatch) -> None:
    """One lookup per connection. With a second one the answer could change."""
    table, lookups = names
    table["blog.example.com"] = ["10.0.0.5", "203.0.114.7"]
    opened: list[tuple[str, int]] = []

    def connect(address, *args, **kwargs):
        opened.append(address)
        raise ConnectionRefusedError

    monkeypatch.setattr(socket, "create_connection", connect)
    with pytest.raises(error.URLError):
        UrllibHttpApiClient().get("https://blog.example.com/", headers={})

    assert opened == [("203.0.114.7", 443)]
    assert lookups == ["blog.example.com"]


def test_a_redirect_to_the_inside_stops_there(server, names, private_hosts) -> None:
    inside = _Server()
    try:
        names[0]["inside.example.com"] = ["127.0.0.1"]
        private_hosts("ghost.test")
        names[0]["ghost.test"] = ["127.0.0.1"]
        server.location = f"http://inside.example.com:{inside.port}/secret"

        with pytest.raises(GhostAddressNotAllowedError):
            UrllibHttpApiClient().get(f"http://ghost.test:{server.port}/", headers={})
        with pytest.raises(_UnsafeSiteURL):
            _fetch_site_root(f"http://ghost.test:{server.port}/")

        assert server.connections == 2
        assert inside.connections == 0
    finally:
        inside.close()


@pytest.mark.parametrize("url", ["file:///etc/hosts", "ftp://blog.example.com/x"])
def test_only_web_addresses_are_opened(url, private_hosts) -> None:
    with pytest.raises(error.URLError):
        ghost_opener().open(url, timeout=1)


def test_a_named_private_host_is_reachable(server, names, private_hosts) -> None:
    names[0]["ghost"] = ["127.0.0.1"]
    private_hosts("ghost")

    check_ghost_host("ghost")
    response = UrllibHttpApiClient().get(f"http://ghost:{server.port}/ghost/", headers={})

    assert response.status_code == 200
    # The name stays in the request, only the connection uses the address.
    assert server.requests == [(f"ghost:{server.port}", "/ghost/")]


def test_https_asks_for_a_certificate_for_the_name(server, names, private_hosts, monkeypatch) -> None:
    names[0]["blog.example.com"] = ["203.0.114.7"]
    asked: list[str | None] = []
    real = socket.create_connection
    monkeypatch.setattr(
        socket, "create_connection", lambda *args, **kwargs: real(("127.0.0.1", server.port), 2)
    )

    def wrap(self, sock, *args, server_hostname=None, **kwargs):
        asked.append(server_hostname)
        assert self.check_hostname and self.verify_mode == ssl.CERT_REQUIRED
        raise ssl.SSLError("far enough")

    monkeypatch.setattr(ssl.SSLContext, "wrap_socket", wrap)
    with pytest.raises(error.URLError):
        UrllibHttpApiClient().get("https://blog.example.com/", headers={})

    assert asked == ["blog.example.com"]


class _Credentials:
    def __init__(self, address: str) -> None:
        self._address = address

    def get_credentials(self, tenant_ctx: TenantContext, provider_key: str) -> dict[str, str]:
        del tenant_ctx, provider_key
        return {"api_base_url": self._address, "admin_api_key": "abc:0123"}


def test_the_connection_check_names_the_address(names, private_hosts) -> None:
    names[0]["blog.example.com"] = ["10.0.0.5"]
    adapter = GhostCmsAdapter(
        http_client=UrllibHttpApiClient(), credential_provider=_Credentials("https://blog.example.com")
    )

    with pytest.raises(GhostAddressNotAllowedError, match="blog.example.com points to"):
        adapter.health_check(TenantContext(tenant_slug="acme"))


def test_a_failed_lookup_stays_a_network_problem(names, private_hosts, monkeypatch) -> None:
    """It passes by itself, so it must not read like a wrong address."""

    def fails(*args, **kwargs):
        raise socket.gaierror("temporary failure in name resolution")

    monkeypatch.setattr(socket, "getaddrinfo", fails)
    adapter = GhostCmsAdapter(
        http_client=UrllibHttpApiClient(), credential_provider=_Credentials("https://blog.example.com")
    )

    assert adapter.health_check(TenantContext(tenant_slug="acme"))["code"] == "transport_error"
    with pytest.raises(CmsApplyEntitlementError):
        adapter._find_member("https://blog.example.com/members/", "a@example.com", {})


def test_the_error_still_counts_as_not_connected() -> None:
    assert issubclass(GhostAddressNotAllowedError, MissingCredentialsError)
