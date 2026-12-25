# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""What the setup saves is what the installation then uses."""
import importlib
import json
import socketserver
import threading
from datetime import timedelta

import pytest
from django.apps import apps
from django.core import mail as django_mail
from django.core.cache import cache
from django.test import Client
from django.utils import timezone

from payglue_backend.authn import local_identity
from payglue_backend.authn.lifecycle_emails import _send_branded
from payglue_backend.core.public_urls import app_url
from payglue_backend.installation import config, digest, mail
from payglue_backend.installation.models import Installation
from payglue_backend.installation.views import runs_locally
from payglue_backend.tenants.models import Tenant, UserProfile
from payglue_backend.webhooks.models import WebhookInboundEvent

pytestmark = pytest.mark.django_db

PASSWORD = "correct-horse-staple-42"
PLACE = {"mode": "server", "address": "https://pay.example.com/"}
SECRET = "smtp-secret-7431"


@pytest.fixture(autouse=True)
def _environment(settings):
    # What the compose file fills in when nobody configured anything.
    cache.clear()
    settings.PUBLIC_APP_BASE_URL = "http://localhost:5173"
    settings.INSTALLATION_MODE = ""
    settings.INTERNAL_ADMIN_EMAIL = ""
    settings.RESEND_API_KEY = ""
    settings.DEFAULT_FROM_EMAIL = "PayGlue OS <noreply@localhost>"
    settings.EMAIL_REDIRECT_TO = ""


class _Handler(socketserver.StreamRequestHandler):
    def handle(self) -> None:
        def say(line: str) -> None:
            self.wfile.write(f"{line}\r\n".encode())

        say("220 test")
        while line := self.rfile.readline().decode().strip():
            word = line.split()[0].upper()
            if word in ("EHLO", "HELO"):
                say("250-test")
                say("250 AUTH PLAIN")
            elif word == "AUTH":
                self.server.logins.append(line)
                say("235 ok" if self.server.accepts else "535 no")
            elif word == "DATA":
                say("354 go")
                body = []
                while (part := self.rfile.readline().decode()) != ".\r\n":
                    body.append(part)
                self.server.mails.append("".join(body))
                say("250 ok")
            elif word == "RCPT":
                self.server.recipients.append(line)
                say("250 ok")
            elif word == "QUIT":
                say("221 bye")
                return
            else:
                say("250 ok")


@pytest.fixture
def smtp():
    """A mail server that really listens."""
    with socketserver.ThreadingTCPServer(("127.0.0.1", 0), _Handler) as server:
        server.daemon_threads = True
        server.mails, server.recipients, server.logins, server.accepts = [], [], [], True
        threading.Thread(target=server.serve_forever, daemon=True).start()
        yield server
        server.shutdown()


def _smtp_form(server, **changes) -> dict:
    return {
        "service": "smtp",
        "host": "127.0.0.1",
        "port": server.server_address[1],
        "security": "none",
        "user": "payglue",
        "secret": SECRET,
        "sender": "PayGlue <pay@example.com>",
        **changes,
    }


def _first_account(place=PLACE) -> dict[str, str]:
    body = {"email": "owner@example.com", "password": PASSWORD}
    if place is not None:
        body["place"] = place
    resp = Client().post("/api/v1/auth/local/bootstrap", data=body, content_type="application/json")
    assert resp.status_code == 200, resp.content
    return {"HTTP_AUTHORIZATION": f"Bearer {resp.json()['access_token']}"}


def _call(method: str, path: str, data=None, auth=None):
    return getattr(Client(), method)(
        f"/api/v1/installation/system{path}",
        data=data,
        content_type="application/json",
        **(auth or {}),
    )


class TestBeforeTheFirstAccount:
    def test_nobody_can_read_or_write_anything(self, smtp) -> None:
        assert _call("get", "").status_code in (401, 403)
        assert _call("patch", "", {"place": PLACE}).status_code in (401, 403)
        assert _call("post", "/test-mail", _smtp_form(smtp)).status_code in (401, 403)
        assert smtp.mails == []
        assert not Installation.objects.exists()

    def test_the_address_is_saved_together_with_the_account(self) -> None:
        _first_account()
        assert config.address() == "https://pay.example.com"
        assert runs_locally() is False

    def test_a_wrong_address_creates_no_account(self) -> None:
        for address in ("pay.example.com", "https://pay.example.com/t/x", "ftp://x.example", "https://u:p@x.example", "https://a b"):
            resp = Client().post(
                "/api/v1/auth/local/bootstrap",
                data={"email": "a@example.com", "password": PASSWORD, "place": {"mode": "server", "address": address}},
                content_type="application/json",
            )
            assert resp.status_code == 400, address
        assert not UserProfile.objects.exists()

    def test_a_second_attempt_cannot_change_the_address(self) -> None:
        _first_account()
        resp = Client().post(
            "/api/v1/auth/local/bootstrap",
            data={"email": "b@example.com", "password": PASSWORD, "place": {"mode": "server", "address": "https://evil.example"}},
            content_type="application/json",
        )
        assert resp.status_code == 409
        assert config.address() == "https://pay.example.com"


class TestWhoMay:
    def test_only_the_first_account(self, smtp) -> None:
        _first_account()
        other = local_identity.create_user("mate@example.com", PASSWORD)
        token, _ = local_identity.issue_token(other)
        auth = {"HTTP_AUTHORIZATION": f"Bearer {token}"}
        assert _call("get", "", auth=auth).status_code == 403
        assert _call("patch", "", {"place": PLACE}, auth).status_code == 403
        assert _call("post", "/test-mail", _smtp_form(smtp), auth).status_code == 403
        assert smtp.mails == []


class TestTheSavedValuesCount:
    def test_links_and_mode_follow_the_setup_and_not_the_defaults(self) -> None:
        assert app_url("/x") == "http://localhost:5173/x"
        assert runs_locally() is True
        auth = _first_account()
        assert app_url("/x") == "https://pay.example.com/x"
        resp = _call("patch", "", {"place": {"mode": "local", "address": "http://localhost:5173"}}, auth)
        assert resp.status_code == 200
        assert runs_locally() is True

    def test_an_invitation_goes_out_through_the_saved_server(self, smtp) -> None:
        auth = _first_account()
        assert _call("patch", "", {"mail": _smtp_form(smtp)}, auth).status_code == 200
        local_identity.invite_user("mate@example.com", invited_by="owner@example.com", tenant_slug="notes")
        [sent] = smtp.mails
        assert "https://pay.example.com/auth/reset?id=" in sent.replace("=\r\n", "").replace("=3D", "=")
        assert "From: PayGlue <pay@example.com>" in sent
        assert "mate@example.com" in smtp.recipients[0]
        assert len(smtp.logins) == 1

    def test_without_anything_saved_the_environment_sends(self) -> None:
        _first_account()
        _send_branded("Hello", "Hi", ["a@example.com"])
        assert django_mail.outbox[0].from_email == "PayGlue OS <noreply@localhost>"

    def test_the_staging_redirect_also_holds_for_smtp(self, smtp, settings) -> None:
        settings.EMAIL_REDIRECT_TO = "staging@example.com"
        auth = _first_account()
        _call("patch", "", {"mail": _smtp_form(smtp)}, auth)
        _send_branded("Hello", "Hi", ["reader@example.com"])
        assert [("staging@example.com" in r) for r in smtp.recipients] == [True]

    def test_not_now_writes_to_the_log(self, capsys) -> None:
        auth = _first_account()
        assert _call("patch", "", {"mail": {"service": "log"}}, auth).status_code == 200
        assert mail.sends() is False
        _send_branded("Hello", "Hi there", ["a@example.com"])
        assert "Hi there" in capsys.readouterr().out
        assert django_mail.outbox == []


class TestTheSecret:
    def test_it_is_encrypted_and_never_comes_back(self, smtp) -> None:
        auth = _first_account()
        resp = _call("patch", "", {"mail": _smtp_form(smtp)}, auth)
        assert SECRET not in resp.content.decode()
        assert resp.json()["mail"]["secret_stored"] is True
        row = Installation.load()
        assert row.mail_secret_enc and SECRET not in row.mail_secret_enc

    def test_it_stays_when_left_out_but_only_for_the_same_server(self, smtp) -> None:
        auth = _first_account()
        _call("patch", "", {"mail": _smtp_form(smtp)}, auth)
        same = _smtp_form(smtp, secret="", sender="Other <pay@example.com>")
        assert _call("patch", "", {"mail": same}, auth).status_code == 200
        assert mail.MailSettings.of(Installation.load()).secret == SECRET
        for change in ({"host": "mail.evil.example"}, {"user": "other"}, {"port": 26}):
            resp = _call("patch", "", {"mail": _smtp_form(smtp, secret="", **change)}, auth)
            assert resp.status_code == 400 and "secret" in resp.json()

    def test_changing_the_service_forgets_it(self, smtp) -> None:
        auth = _first_account()
        _call("patch", "", {"mail": _smtp_form(smtp)}, auth)
        resp = _call("patch", "", {"mail": {"service": "resend", "sender": "pay@example.com"}}, auth)
        assert resp.json() == {"secret": ["Enter the API key."]}
        _call("patch", "", {"mail": {"service": "log"}}, auth)
        assert Installation.load().mail_secret_enc == ""

    def test_the_key_rotation_knows_it(self) -> None:
        from payglue_backend.tenants.management.commands.rotate_credential_key import ENCRYPTED_FIELDS

        stored = {f.name for f in Installation._meta.fields if f.name.endswith("_enc")}
        assert stored == {field for model, field in ENCRYPTED_FIELDS if model is Installation}


class TestTheTestMail:
    def test_it_only_goes_to_whoever_asks_and_saves_nothing(self, smtp) -> None:
        auth = _first_account()
        resp = _call("post", "/test-mail", {**_smtp_form(smtp), "to": "victim@example.com"}, auth)
        assert resp.json() == {"sent_to": "owner@example.com"}
        assert len(smtp.recipients) == 1 and "owner@example.com" in smtp.recipients[0]
        assert Installation.load().mail_service == ""

    def test_it_says_what_is_wrong(self, smtp, monkeypatch) -> None:
        auth = _first_account()
        smtp.accepts = False
        resp = _call("post", "/test-mail", _smtp_form(smtp), auth)
        assert resp.status_code == 502
        assert resp.json()["detail"] == "The mail server did not accept the user or the password."
        resp = _call("post", "/test-mail", _smtp_form(smtp, port=1), auth)
        assert resp.json()["detail"].startswith("No answer from 127.0.0.1 on port 1.")
        assert SECRET not in resp.content.decode()

    def test_the_answer_of_an_api_is_reduced_to_its_sentence(self) -> None:
        how = mail.MailSettings(service="resend")
        exc = RuntimeError('Resend API 403: {"message": "The domain is not verified."}')
        assert mail.explain(exc, how) == "Resend API 403: The domain is not verified."
        assert mail.explain(RuntimeError("Brevo API 502: <html>"), how) == "Brevo API 502: no reason given"

    def test_brevo_gets_both_parts_and_the_key(self, monkeypatch) -> None:
        seen = {}

        class _Answer:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self):
                return b"{}"

        def _open(req, timeout):
            seen.update(url=req.full_url, headers=dict(req.header_items()), body=json.loads(req.data))
            return _Answer()

        monkeypatch.setattr(mail.request, "urlopen", _open)
        auth = _first_account()
        form = {"service": "brevo", "secret": "xkeysib-1", "sender": "PayGlue <pay@example.com>"}
        assert _call("post", "/test-mail", form, auth).status_code == 200
        assert seen["url"] == "https://api.brevo.com/v3/smtp/email"
        assert seen["headers"]["Api-key"] == "xkeysib-1"
        assert seen["body"]["sender"] == {"name": "PayGlue", "email": "pay@example.com"}
        assert seen["body"]["to"] == [{"email": "owner@example.com"}]
        assert seen["body"]["htmlContent"] and seen["body"]["textContent"]


class TestFinishing:
    def _status(self) -> dict:
        return Client().get("/api/v1/auth/local/status").json()

    def test_the_setup_stays_open_until_it_is_finished(self) -> None:
        assert self._status() == {"needs_setup": True, "setup_finished": False}
        auth = _first_account()
        assert self._status() == {"needs_setup": False, "setup_finished": False}
        _call("patch", "", {"setup_finished": True}, auth)
        assert self._status() == {"needs_setup": False, "setup_finished": True}

    def test_a_publication_settles_it(self) -> None:
        _first_account()
        Tenant.objects.create(slug="notes", schema_name="tenant_notes")
        assert self._status()["setup_finished"] is True

    def test_an_installation_from_before_never_sees_it(self) -> None:
        migration = importlib.import_module("payglue_backend.installation.migrations.0002_setup")
        migration.past_the_setup(apps, None)
        assert not Installation.objects.exists()
        UserProfile.objects.create(firebase_uid="old", email="old@example.com")
        migration.past_the_setup(apps, None)
        assert self._status() == {"needs_setup": False, "setup_finished": True}


def _event(slug: str, status: str, hours_ago: int = 1) -> None:
    event = WebhookInboundEvent.objects.create(
        tenant_slug=slug, provider="polar", status=status, payload_raw=b"", endpoint_path="/"
    )
    WebhookInboundEvent.objects.filter(pk=event.pk).update(
        created_at=timezone.now() - timedelta(hours=hours_ago)
    )


class TestTheSummary:
    @pytest.fixture
    def notices(self):
        auth = _first_account()

        def _set(kind: str) -> None:
            resp = _call("patch", "", {"notices": {"email": "ops@example.com", "digest": kind}}, auth)
            assert resp.status_code == 200, resp.content

        return _set

    def test_only_on_days_with_problems(self, notices) -> None:
        notices("problems")
        _event("notes", "processed")
        _event("notes", "dead_letter", hours_ago=30)
        assert digest.send() is False
        _event("notes", "dead_letter")
        assert digest.send() is True
        [sent] = django_mail.outbox
        assert sent.to == ["ops@example.com"]
        assert sent.subject == "PayGlue OS: 1 delivery needs you"
        assert "notes: 1 delivered, 1 waiting for you" in sent.body
        assert "https://pay.example.com/t/notes/events" in sent.body

    def test_every_day_or_never(self, notices) -> None:
        notices("daily")
        assert digest.send() is True
        assert "No purchases" in django_mail.outbox[0].body
        notices("off")
        _event("notes", "dead_letter")
        assert digest.send() is False

    def test_nobody_to_write_to(self) -> None:
        _event("notes", "dead_letter")
        assert digest.send() is False

    def test_a_licence_that_ended_is_said_once(self, notices, monkeypatch) -> None:
        notices("problems")
        row = Installation.load()
        row.licence_state, row.licence_key_enc = "active", "x"
        row.save()

        def _ended(installation, **_) -> None:
            installation.licence_state = "expired"
            installation.save()

        monkeypatch.setattr(digest.licence, "refresh", _ended)
        assert digest.send() is True
        assert django_mail.outbox[0].subject == "PayGlue OS: your licence has ended"
        assert digest.send() is False


def test_the_schedule_starts_what_exists(monkeypatch) -> None:
    from payglue_backend.config.celery import app
    from payglue_backend.installation import tasks

    app.loader.import_default_modules()
    assert {entry["task"] for entry in app.conf.beat_schedule.values()} <= set(app.tasks)

    def _fails(name: str) -> None:
        raise SystemExit("nightly jobs failed: x")

    # An exit in here would take the worker down with it.
    monkeypatch.setattr(tasks, "call_command", _fails)
    with pytest.raises(RuntimeError):
        tasks.nightly_jobs()
