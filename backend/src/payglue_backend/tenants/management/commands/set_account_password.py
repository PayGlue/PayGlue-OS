# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""Set the password of an account from the server.

The way back in when the installation sends no mail, so there is no reset link
to click. Whoever can run this already has the database.
"""
import getpass

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from payglue_backend.authn import local_identity
from payglue_backend.tenants.models import UserProfile


class Command(BaseCommand):
    help = "Set the password of an account. Asks for it, so it does not end up in the shell history."

    def add_arguments(self, parser) -> None:
        parser.add_argument("email")

    def handle(self, *args, **options) -> None:
        email = options["email"].strip()
        profile = UserProfile.objects.filter(email__iexact=email).first()
        if profile is None:
            raise CommandError(f"There is no account for {email}.")

        password = getpass.getpass("New password: ")
        if password != getpass.getpass("Once more: "):
            raise CommandError("The two do not match. Nothing was changed.")
        try:
            validate_password(password, user=UserProfile(email=profile.email))
        except ValidationError as exc:
            raise CommandError(" ".join(exc.messages)) from exc

        local_identity.set_password(profile, password)
        self.stdout.write(self.style.SUCCESS(f"Password set for {profile.email}."))
