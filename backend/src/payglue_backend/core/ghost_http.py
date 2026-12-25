# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""HTTP to the Ghost address a publication entered.

The address comes from outside, so it must not lead to the network PayGlue
itself runs in. The name alone does not tell: any domain can point anywhere,
and it can point somewhere else a second later. So the name is resolved once,
right when the connection is opened, and the connection goes to the very
address that was checked. That covers every redirect as well, because each one
opens its own connection.
"""

import ipaddress
import os
import socket
import urllib.request
from functools import lru_cache
from http.client import HTTPConnection, HTTPSConnection

from payglue_backend.core.errors import GhostAddressNotAllowedError

_LOCAL_NAMES = ("localhost", "localhost.localdomain")
_LOCAL_ENDINGS = (".internal", ".local", ".localhost")
# Carries an IPv4 address in its last four bytes.
_NAT64 = ipaddress.ip_network("64:ff9b::/96")


def _is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address)
    if isinstance(ip, ipaddress.IPv6Address):
        inner = ip.ipv4_mapped or ip.sixtofour
        if inner is None and ip in _NAT64:
            inner = ipaddress.IPv4Address(ip.packed[-4:])
        if inner is not None:
            ip = inner
    return ip.is_global and not ip.is_multicast


def _is_allowed_by_name(host: str) -> bool:
    """GHOST_PRIVATE_HOSTS: hosts in our own network that may be called all the
    same, as exact names, comma-separated. Empty means public addresses only."""
    named = os.environ.get("GHOST_PRIVATE_HOSTS", "").lower().split(",")
    return host.lower().rstrip(".") in {name.strip().rstrip(".") for name in named if name.strip()}


def check_ghost_host(host: str | None) -> None:
    """Refuse what the name already gives away, without a lookup.

    Early and cheap, for a clear message. The protection is in the connection.
    """
    name = (host or "").lower().rstrip(".")
    if not name:
        raise GhostAddressNotAllowedError("")
    if _is_allowed_by_name(name):
        return
    try:
        local = not _is_public(name)
    except ValueError:
        local = name in _LOCAL_NAMES or name.endswith(_LOCAL_ENDINGS)
    if local:
        raise GhostAddressNotAllowedError(name)


def _connect(address, timeout=None, source_address=None) -> socket.socket:
    """socket.create_connection, but only to addresses that were checked."""
    host, port = address
    found = list(
        dict.fromkeys(
            info[4][0] for info in socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
        )
    )
    permitted = found if _is_allowed_by_name(host) else [ip for ip in found if _is_public(ip)]
    if not permitted:
        raise GhostAddressNotAllowedError(host)
    for ip in permitted[:-1]:
        try:
            return socket.create_connection((ip, port), timeout, source_address)
        except OSError:
            continue
    return socket.create_connection((permitted[-1], port), timeout, source_address)


# http.client opens its socket through this attribute. The host name stays on
# the connection, so the Host header and the certificate check are unchanged.
class _CheckedHTTPConnection(HTTPConnection):
    def __init__(self, *args, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        self._create_connection = _connect


class _CheckedHTTPSConnection(HTTPSConnection):
    def __init__(self, *args, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        self._create_connection = _connect


class _CheckedHTTPHandler(urllib.request.HTTPHandler):
    def http_open(self, req):
        return self.do_open(_CheckedHTTPConnection, req)


class _CheckedHTTPSHandler(urllib.request.HTTPSHandler):
    def https_open(self, req):
        return self.do_open(_CheckedHTTPSConnection, req, context=self._context)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@lru_cache(maxsize=2)
def ghost_opener(*, follow_redirects: bool = True) -> urllib.request.OpenerDirector:
    """An opener for http and https only.

    Put together by hand: build_opener would add file: and ftp:, and ftp: is
    something a redirect may lead to.
    """
    opener = urllib.request.OpenerDirector()
    for handler in (
        urllib.request.ProxyHandler,
        urllib.request.UnknownHandler,
        _CheckedHTTPHandler,
        _CheckedHTTPSHandler,
        urllib.request.HTTPDefaultErrorHandler,
        urllib.request.HTTPRedirectHandler if follow_redirects else _NoRedirect,
        urllib.request.HTTPErrorProcessor,
    ):
        opener.add_handler(handler())
    return opener
