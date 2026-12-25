# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""Answers the webhook address the dashboard shows.

The dashboard hands out /webhooks/<provider>?tenant=<slug>&key=<key>, the
webhook endpoint lives under /t/<slug>/webhooks/<provider>/<key>/. A proxy in
front can translate between the two. Without one, this does, so an installation
receives purchases with nothing but a reverse proxy in front of it.
"""
import re
from collections.abc import Callable

from django.http import HttpRequest, HttpResponse, HttpResponseNotFound

_ADDRESS = re.compile(r"^/webhooks/(?P<provider>[a-z0-9_-]+)/?$")
_SLUG = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
_KEY = re.compile(r"[A-Za-z0-9_-]+")


class WebhookAddressMiddleware:
    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self._get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        match = _ADDRESS.match(request.path_info)
        if match is None:
            return self._get_response(request)

        slug = request.GET.get("tenant", "")
        key = request.GET.get("key", "")
        if not _SLUG.fullmatch(slug) or not _KEY.fullmatch(key):
            return HttpResponseNotFound()

        # Whether the key is the right one is decided at the endpoint, the same
        # way as for a request that arrives there directly.
        request.path_info = f"/t/{slug}/webhooks/{match['provider']}/{key}/"
        return self._get_response(request)
