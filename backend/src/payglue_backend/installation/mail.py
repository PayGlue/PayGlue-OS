# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""How mail leaves this installation.

Set up in the dashboard: SMTP, Resend or Brevo. As long as nothing is saved
there, Django's EMAIL_BACKEND decides, configured through the environment.
"""
import json
import smtplib
import socket
import ssl
from dataclasses import dataclass
from email.utils import parseaddr
from urllib import error, request

from django.conf import settings
from django.core.mail.backends.base import BaseEmailBackend
from django.core.mail.backends.smtp import EmailBackend as SMTPEmailBackend

from payglue_backend.core.console_email import PlainConsoleEmailBackend
from payglue_backend.core.email_backend import ResendAPIEmailBackend, redirected
from payglue_backend.installation import config
from payglue_backend.installation.models import Installation
from payglue_backend.webhooks.credentials import FernetCipher

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"
TIMEOUT = 10
# Marks a backend that is configured here and not through Django's settings.
_ALIAS = "installation"

_Service = Installation.MailService
_Security = Installation.MailSecurity


class MailNotSent(Exception):
    """With a message fit to show the administrator."""


class _SMTPBackend(SMTPEmailBackend):
    def send_messages(self, email_messages) -> int:
        return super().send_messages([redirected(message) for message in email_messages]) or 0


class BrevoAPIEmailBackend(BaseEmailBackend):
    def __init__(self, *, api_key: str, alias=None, **kwargs) -> None:
        super().__init__(alias=alias, **kwargs)
        self._api_key = api_key

    def send_messages(self, email_messages) -> int:
        for message in email_messages:
            self._send(redirected(message))
        return len(email_messages)

    def _send(self, message) -> None:
        payload: dict[str, object] = {
            "sender": _person(message.from_email),
            "to": [_person(address) for address in message.to],
            "subject": message.subject,
            "textContent": message.body,
        }
        if message.cc:
            payload["cc"] = [_person(address) for address in message.cc]
        if message.bcc:
            payload["bcc"] = [_person(address) for address in message.bcc]
        if message.reply_to:
            payload["replyTo"] = _person(message.reply_to[0])
        if message.extra_headers:
            payload["headers"] = dict(message.extra_headers)
        for content, mimetype in getattr(message, "alternatives", []) or []:
            if mimetype == "text/html":
                payload["htmlContent"] = content
                break

        req = request.Request(
            url=BREVO_API_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "api-key": self._api_key,
                "Content-Type": "application/json",
                "Accept": "application/json",
                "User-Agent": "PayGlue-OS",
            },
            method="POST",
        )
        try:
            with request.urlopen(req, timeout=TIMEOUT) as resp:
                resp.read()
        except error.HTTPError as exc:
            body = exc.read().decode("utf-8", "replace") if exc.fp else ""
            raise RuntimeError(f"Brevo API {exc.code}: {body}") from exc


def _person(address: str) -> dict[str, str]:
    name, email = parseaddr(address)
    # Brevo takes names of up to 70 characters.
    return {"name": name[:70], "email": email} if name else {"email": email}


@dataclass(frozen=True)
class MailSettings:
    service: str
    host: str = ""
    port: int | None = None
    security: str = ""
    user: str = ""
    secret: str = ""
    sender: str = ""

    @classmethod
    def of(cls, row: Installation | None) -> "MailSettings | None":
        if row is None or not row.mail_service:
            return None
        return cls(
            service=row.mail_service,
            host=row.mail_host,
            port=row.mail_port,
            security=row.mail_security,
            user=row.mail_user,
            secret=FernetCipher().decrypt(row.mail_secret_enc) if row.mail_secret_enc else "",
            sender=row.mail_sender,
        )

    def backend(self) -> BaseEmailBackend:
        if self.service == _Service.RESEND:
            return ResendAPIEmailBackend(api_key=self.secret, alias=_ALIAS)
        if self.service == _Service.BREVO:
            return BrevoAPIEmailBackend(api_key=self.secret, alias=_ALIAS)
        if self.service == _Service.SMTP:
            return _SMTPBackend(
                alias=_ALIAS,
                host=self.host,
                port=self.port,
                username=self.user,
                password=self.secret,
                use_tls=self.security == _Security.STARTTLS,
                use_ssl=self.security == _Security.TLS,
                timeout=TIMEOUT,
            )
        return PlainConsoleEmailBackend(alias=_ALIAS)


def sender() -> str:
    row = config.stored()
    return (row.mail_sender if row and row.mail_service else "") or settings.DEFAULT_FROM_EMAIL


def deliver(message, using: MailSettings | None = None) -> None:
    """Send a message the way this installation is set up to. Raises when it fails."""
    how = using or MailSettings.of(config.stored())
    if how is None:
        message.send()
    else:
        how.backend().send_messages([message])


def set_up_in_environment() -> bool:
    """Whether .env already holds a mail service that really sends."""
    backend = settings.EMAIL_BACKEND
    if backend.endswith("ResendAPIEmailBackend"):
        return bool(settings.RESEND_API_KEY)
    return not backend.lower().endswith(("consoleemailbackend", "console.emailbackend"))


def sends() -> bool:
    """Whether mail really leaves this installation."""
    row = config.stored()
    if row is None or not row.mail_service:
        return set_up_in_environment()
    return row.mail_service != _Service.LOG


def explain(exc: Exception, how: MailSettings) -> str:
    """What went wrong, for the person who is entering the settings."""
    if isinstance(exc, smtplib.SMTPAuthenticationError):
        return "The mail server did not accept the user or the password."
    if isinstance(exc, (smtplib.SMTPSenderRefused, smtplib.SMTPRecipientsRefused)):
        return f"The mail server refused the sender or the recipient: {_smtp_reason(exc)}"
    if isinstance(exc, smtplib.SMTPNotSupportedError):
        return "The mail server does not support this encryption. Try another one."
    if isinstance(exc, ssl.SSLCertVerificationError):
        return f"The certificate of {how.host} is not valid for this address."
    if isinstance(exc, (ssl.SSLError, smtplib.SMTPServerDisconnected)):
        return "The mail server ended the connection. Port and encryption probably do not match."
    if isinstance(exc, socket.gaierror):
        return f"There is no server at {how.host}. Check the spelling."
    if isinstance(exc, (TimeoutError, ConnectionError, error.URLError)):
        if how.service == _Service.SMTP:
            return (
                f"No answer from {how.host} on port {how.port}. Some hosting providers block "
                "mail ports. Resend and Brevo work without them."
            )
        return "The mail service could not be reached."
    if isinstance(exc, smtplib.SMTPException):
        return f"The mail server answered: {_smtp_reason(exc)}"
    if isinstance(exc, RuntimeError):
        return _api_reason(str(exc))
    return "The mail could not be sent. The log has the details."


def _smtp_reason(exc: Exception) -> str:
    reason = getattr(exc, "smtp_error", None)
    if reason is None and getattr(exc, "recipients", None):
        reason = next(iter(exc.recipients.values()))[1]
    if isinstance(reason, bytes):
        reason = reason.decode("utf-8", "replace")
    return str(reason or exc)[:300]


def _api_reason(text: str) -> str:
    """"Resend API 403: {json}" down to the sentence inside."""
    label, _, body = text.partition(": ")
    try:
        message = json.loads(body).get("message")
    except (ValueError, AttributeError):
        message = None
    return f"{label}: {message or 'no reason given'}"[:300]
