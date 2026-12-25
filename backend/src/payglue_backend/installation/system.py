# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The address, the mail service and the notices, as the dashboard edits them.

Everything here belongs to the account that set up the installation. The one
exception is the address given together with the first account, because at that
moment nobody can be signed in yet. It is checked here and written there.
"""
import re
from email.utils import formataddr, parseaddr
from urllib.parse import urlsplit

from django.core.exceptions import ValidationError
from django.core.validators import validate_email

from payglue_backend.installation import config, mail
from payglue_backend.installation.models import Installation
from payglue_backend.webhooks.credentials import FernetCipher

_HOST = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?")
_Service = Installation.MailService


class Invalid(Exception):
    """Which field is wrong, and a message fit to show."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field


def _text(data: dict, field: str, limit: int) -> str:
    value = data.get(field, "")
    if value is None:
        return ""
    if not isinstance(value, str) or len(value) > limit or any(ord(c) < 32 for c in value):
        raise Invalid(field, "Check this value.")
    return value.strip()


def _choice(data: dict, field: str, choices) -> str:
    value = data.get(field)
    if value not in choices.values or not value:
        raise Invalid(field, "Pick one of the options.")
    return value


def checked_place(data: dict) -> dict[str, str]:
    """Where the installation runs and under which address."""
    mode = _choice(data, "mode", Installation.Mode)
    raw = _text(data, "address", 255)
    try:
        parts = urlsplit(raw)
        port = parts.port
    except ValueError:
        parts, port = urlsplit(""), None
    host = parts.hostname or ""
    if parts.scheme not in ("http", "https") or not _HOST.fullmatch(host) or parts.username:
        raise Invalid("address", "Enter the whole address, for example https://pay.your-domain.com.")
    if parts.path not in ("", "/") or parts.query or parts.fragment:
        raise Invalid("address", "Only the address itself, without anything after the domain.")
    return {"mode": mode, "address": f"{parts.scheme}://{host}" + (f":{port}" if port else "")}


def _checked_sender(data: dict) -> str:
    name, address = parseaddr(_text(data, "sender", 320))
    try:
        validate_email(address)
    except ValidationError:
        raise Invalid("sender", "Enter an email address, or a name with the address in <>.") from None
    return f"{name} <{address}>" if name.isascii() and name.replace(" ", "").isalnum() else (
        formataddr((name, address)) if name else address
    )


def checked_mail(data: dict, row: Installation) -> mail.MailSettings:
    """The mail settings from the form. A secret that is left out stays the one
    that is stored, but only for the server it was entered for."""
    service = _choice(data, "service", _Service)
    if service == _Service.LOG:
        return mail.MailSettings(service=service)

    host, port, security, user = "", None, "", ""
    if service == _Service.SMTP:
        host = _text(data, "host", 253)
        if not _HOST.fullmatch(host):
            raise Invalid("host", "Enter the name of the mail server, for example smtp.your-domain.com.")
        port = data.get("port")
        if isinstance(port, bool) or not isinstance(port, int) or not 1 <= port <= 65535:
            raise Invalid("port", "Enter a port, usually 587 or 465.")
        security = _choice(data, "security", Installation.MailSecurity)
        user = _text(data, "user", 254)

    secret = _text(data, "secret", 500)
    if not secret:
        stored = mail.MailSettings.of(row)
        same = stored is not None and (stored.service, stored.host, stored.port, stored.user) == (
            service, host, port, user,
        )
        if same:
            secret = stored.secret
        needed = service != _Service.SMTP or bool(user)
        if needed and not secret:
            raise Invalid(
                "secret",
                "Enter the password." if service == _Service.SMTP else "Enter the API key.",
            )
    return mail.MailSettings(
        service=service, host=host, port=port, security=security, user=user,
        secret=secret, sender=_checked_sender(data),
    )


def save_mail(row: Installation, how: mail.MailSettings) -> None:
    row.mail_service = how.service
    row.mail_host = how.host
    row.mail_port = how.port
    row.mail_security = how.security
    row.mail_user = how.user
    row.mail_secret_enc = FernetCipher().encrypt(how.secret) if how.secret else ""
    row.mail_sender = how.sender


def checked_notices(data: dict) -> dict[str, str]:
    email = _text(data, "email", 254)
    try:
        validate_email(email)
    except ValidationError:
        raise Invalid("email", "Enter an email address.") from None
    return {"notice_email": email, "digest": _choice(data, "digest", Installation.Digest)}


def describe(row: Installation) -> dict[str, object]:
    return {
        "place": {"mode": row.mode or None, "address": config.address()},
        "mail": {
            # None: nothing saved, the environment decides.
            "service": row.mail_service or None,
            "in_environment": mail.set_up_in_environment(),
            "host": row.mail_host,
            "port": row.mail_port,
            "security": row.mail_security or None,
            "user": row.mail_user,
            # Never the secret itself.
            "secret_stored": bool(row.mail_secret_enc),
            "sender": row.mail_sender,
        },
        "notices": {"email": config.notice_email(), "digest": row.digest, "saved": bool(row.notice_email)},
        "setup_finished": row.setup_finished_at is not None,
    }
