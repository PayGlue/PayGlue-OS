# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
from io import StringIO

from django.core.mail import EmailMultiAlternatives

from payglue_backend.core.console_email import PlainConsoleEmailBackend


def test_a_long_link_stays_in_one_piece() -> None:
    link = "http://localhost:5173/auth/reset?id=Mg&token=" + "a1b2" * 20
    message = EmailMultiAlternatives("Invited", f"Hi,\n\n{link}\n", to=["mate@example.com"])
    message.attach_alternative("<p>Hi</p>", "text/html")
    out = StringIO()

    assert PlainConsoleEmailBackend(stream=out).send_messages([message]) == 1

    assert link in out.getvalue().splitlines()
    assert "mate@example.com" in out.getvalue()
