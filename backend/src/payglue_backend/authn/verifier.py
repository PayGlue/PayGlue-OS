# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
import base64
import json
import time
from dataclasses import dataclass
from typing import Protocol


class AuthTokenError(Exception):
    """Base auth token verification error."""


class InvalidAuthTokenError(AuthTokenError):
    """Token failed verification."""


class ExpiredAuthTokenError(AuthTokenError):
    """Token is expired."""


class AuthVerificationUnavailableError(AuthTokenError):
    """Token verification backend is unavailable."""


@dataclass(frozen=True)
class VerifiedTokenClaims:
    firebase_uid: str
    email: str


class AuthTokenVerifier(Protocol):
    def verify(self, token: str) -> VerifiedTokenClaims: ...


def _decode_jwt_payload(payload_b64: str) -> dict:
    padding = "=" * (-len(payload_b64) % 4)
    try:
        return json.loads(base64.urlsafe_b64decode(payload_b64 + padding))
    except Exception as exc:
        raise InvalidAuthTokenError from exc


def _extract_claims(payload: dict) -> VerifiedTokenClaims:
    exp = payload.get("exp")
    if isinstance(exp, (int, float)) and time.time() > exp:
        raise ExpiredAuthTokenError

    uid = payload.get("sub")
    email = payload.get("email")
    if not isinstance(uid, str) or not uid:
        raise InvalidAuthTokenError
    # Only the top-level claim is set by the identity provider.
    # `user_metadata` belongs to the user, who can write any address into it,
    # and the profile lookup links accounts by email.
    if not isinstance(email, str) or not email:
        raise InvalidAuthTokenError

    return VerifiedTokenClaims(firebase_uid=uid, email=email)


class LocalAuthTokenVerifier:
    """Verifies tokens this installation issued itself.

    Two things beyond the signature:

    * the `iss` claim has to name this application, otherwise a token minted
      elsewhere against a shared secret would be accepted here;
    * the password fingerprint is compared against the row, so changing a
      password retires every token that was issued before it. Costs one indexed
      lookup per request, and it is what makes a password change mean anything
      without a session table to clear.
    """

    def verify(self, token: str) -> VerifiedTokenClaims:
        import hashlib
        import hmac as hmac_mod

        from payglue_backend.authn import local_identity

        parts = token.split(".")
        if len(parts) != 3:
            raise InvalidAuthTokenError

        header_b64, payload_b64, sig_b64 = parts
        signing_input = f"{header_b64}.{payload_b64}".encode("utf-8")
        secret = local_identity._signing_key()

        expected_sig = hmac_mod.new(secret, signing_input, hashlib.sha256).digest()
        try:
            padding = "=" * (-len(sig_b64) % 4)
            received_sig = base64.urlsafe_b64decode(sig_b64 + padding)
        except Exception as exc:
            raise InvalidAuthTokenError from exc
        if not hmac_mod.compare_digest(expected_sig, received_sig):
            raise InvalidAuthTokenError

        payload = _decode_jwt_payload(payload_b64)
        if payload.get("iss") != local_identity.ISSUER:
            raise InvalidAuthTokenError
        # _extract_claims only compares `exp` when there is one, which means a
        # token without the claim would never expire. Nothing can mint such a
        # token without the signing key, so this is not a hole so much as a
        # promise worth keeping: every token we issue has one, so every token
        # we accept must have one.
        if not isinstance(payload.get("exp"), (int, float)):
            raise InvalidAuthTokenError

        claims = _extract_claims(payload)

        from payglue_backend.tenants.models import UserProfile

        profile = UserProfile.objects.filter(firebase_uid=claims.firebase_uid).first()
        if profile is None or not profile.password:
            raise InvalidAuthTokenError
        if payload.get("pwd") != local_identity.password_fingerprint(profile.password):
            raise InvalidAuthTokenError

        return claims


def get_auth_token_verifier() -> AuthTokenVerifier:
    return LocalAuthTokenVerifier()
