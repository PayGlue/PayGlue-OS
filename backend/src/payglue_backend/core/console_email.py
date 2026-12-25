# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""Prints mails into the log instead of sending them, for trying things out.

Django brings a console backend too, but it prints the encoded message, which
breaks long lines apart. An invitation link copied from there does not work.
"""
from django.core.mail.backends.console import EmailBackend as ConsoleEmailBackend


class PlainConsoleEmailBackend(ConsoleEmailBackend):
    def write_message(self, message) -> None:
        self.stream.write(
            f"To: {', '.join(message.recipients())}\nSubject: {message.subject}\n\n{message.body}\n"
        )
        self.stream.write("-" * 79 + "\n")
