# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""Calls to the Polar API, always with a pinned API version."""
import json
from urllib import error, request


POLAR_API_BASE = "https://api.polar.sh"
POLAR_SANDBOX_API_BASE = "https://sandbox-api.polar.sh"


class PolarAccessError(Exception):
    pass


# Polar versions its API by date and rotates the default every quarter (the
# first rotation is 2026-10-01). A request without the header follows whatever
# is current, so a field or payload can change under us without a deploy on
# our side. Pinning keeps the contract we tested against; moving to the next
# version is a deliberate change here, not a calendar event at Polar.
#
# 2026-10 since December 2026: Polar retires 2026-04 on 11 January 2027 and
# answers it with 404 from then on. Nothing we send or read changed between
# the two versions. 2026-10 is in turn removed with the April 2027 release,
# and 2027-01 drops fields we use (subscription.price, product_id and
# product_price_id on checkout links), so that move needs code changes.
POLAR_API_VERSION = "2026-10"

_HEADERS = {
    "User-Agent": "PayGlue/1.0 (https://payglue.io)",
    "Polar-Version": POLAR_API_VERSION,
}


def _get(url: str, api_key: str) -> dict:
    req = request.Request(
        url=url,
        headers={**_HEADERS, "Authorization": f"Bearer {api_key}", "Accept": "application/json"},
        method="GET",
    )
    try:
        with request.urlopen(req, timeout=8) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except error.HTTPError as exc:
        body = exc.read().decode("utf-8") if exc.fp else ""
        raise PolarAccessError(f"Polar API {exc.code}: {body}") from exc


def _patch(url: str, api_key: str, body: dict) -> dict:
    data = json.dumps(body).encode("utf-8")
    req = request.Request(
        url=url,
        data=data,
        headers={
            **_HEADERS,
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="PATCH",
    )
    try:
        with request.urlopen(req, timeout=8) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except error.HTTPError as exc:
        body = exc.read().decode("utf-8") if exc.fp else ""
        raise PolarAccessError(f"Polar API {exc.code}: {body}") from exc


def _post(url: str, api_key: str, body: dict, _redirects: int = 3) -> dict:
    data = json.dumps(body).encode("utf-8")
    headers = {
        **_HEADERS,
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    req = request.Request(url=url, data=data, headers=headers, method="POST")
    try:
        with request.urlopen(req, timeout=8) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except error.HTTPError as exc:
        if exc.code in (307, 308) and _redirects > 0:
            location = exc.headers.get("Location")
            if location:
                return _post(location, api_key, body, _redirects - 1)
        body_text = exc.read().decode("utf-8") if exc.fp else ""
        raise PolarAccessError(f"Polar API {exc.code}: {body_text}") from exc


