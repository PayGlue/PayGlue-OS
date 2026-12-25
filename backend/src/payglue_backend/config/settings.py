# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
#
# HAND-MAINTAINED in the OSS repo (sync script BACKEND_NEVER_SYNC_PATHS).
# Derived from the private settings.py minus everything the internal admin
# console needs (Unfold, django.contrib.admin, sessions, OTP, templates,
# staticfiles). When the private repo gains env vars or defaults, port them
# here by hand as part of the next release.
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlparse



BASE_DIR = Path(__file__).resolve().parent.parent.parent

DEBUG = os.environ.get("DJANGO_DEBUG", "0") == "1"
_running_tests = any("pytest" in arg for arg in sys.argv)

_secret_key = os.environ.get("DJANGO_SECRET_KEY", "")
if not _secret_key:
    if DEBUG or _running_tests:
        import warnings
        warnings.warn(
            "DJANGO_SECRET_KEY is not set — using insecure dev placeholder. "
            "Set DJANGO_SECRET_KEY before running in production.",
            stacklevel=2,
        )
        _secret_key = "dev-only-insecure-do-not-use-in-production"
    else:
        raise RuntimeError(
            "DJANGO_SECRET_KEY environment variable is required and must not be empty."
        )
# The placeholder from .env.example is public, and this key signs the sign-in
# tokens. The compose file up to 1.x never read it, so it may still be there.
if _secret_key.startswith("change-me") and not (DEBUG or _running_tests):
    raise RuntimeError(
        "DJANGO_SECRET_KEY is still the placeholder from .env.example. "
        'Run "sh scripts/create-env.sh", or set a random value of your own.'
    )
SECRET_KEY = _secret_key


def _parse_allowed_hosts() -> list[str]:
    raw = os.environ.get(
        "DJANGO_ALLOWED_HOSTS",
        # Loopback only. This used to name four of our own hostnames, which
        # every installation then accepted Host headers for. Whoever runs this
        # sets their own domain here.
        "localhost,127.0.0.1,0.0.0.0",
    )
    return [host.strip() for host in raw.split(",") if host.strip()]


ALLOWED_HOSTS = _parse_allowed_hosts()

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
CSRF_TRUSTED_ORIGINS = [
    f"https://{host}"
    for host in ALLOWED_HOSTS
    if host not in {"localhost", "127.0.0.1", "0.0.0.0"}
]

# --- Security headers / cookies (PG-196) ---------------------------------
# The admin console must never be framed (clickjacking), and responses must
# not be MIME-sniffed. Safe in every environment.
X_FRAME_OPTIONS = "DENY"
SECURE_CONTENT_TYPE_NOSNIFF = True

# HTTPS-only concerns belong to the proxy in front. Behind it we only turn on the
# cookie-secure flags and send HSTS (with DEBUG off), so http on localhost still
# works. SECURE_SSL_REDIRECT is left off: the proxy redirects already, and
# enabling it here as well risks redirect loops.
#
# HSTS covers this host and nothing else. Whoever runs PayGlue on their main
# domain has other sites below it, and a browser that was told to include those
# refuses them for a year if they have no certificate.
if not DEBUG:
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000  # 1 year

# One list. This used to be split into SHARED_APPS and TENANT_APPS, the names
# django-tenants uses to decide which app lives in the public schema and which
# is installed per tenant. Nothing here was ever routed that way: publications
# share one schema and are told apart by a column. The split described a
# mechanism that did not exist, and the package behind it kept the project on
# an older Django.
INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "payglue_backend.tenants",
    "rest_framework",
    "payglue_backend.webhooks",
    "payglue_backend.installation",
]

MIDDLEWARE = [
    # SecurityMiddleware for the generic hardening headers (nosniff, HSTS).
    # This backend serves an API plus a few GET-only embed endpoints, so it
    # needs none of the session, CSRF or OTP stack a form-based admin does.
    "django.middleware.security.SecurityMiddleware",
    # Clickjacking protection is not part of that stack, and it was missing
    # here. It applies to every response the backend returns, including the
    # HTML the embed endpoints serve.
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    # Before the tenant is resolved, because it puts the tenant in the path.
    "payglue_backend.http.webhook_address.WebhookAddressMiddleware",
    "payglue_backend.http.tenant.TenantPathMiddleware",
]

ROOT_URLCONF = "payglue_backend.config.urls"

TEMPLATES: list[dict[str, object]] = []
WSGI_APPLICATION = "payglue_backend.config.wsgi.application"
ASGI_APPLICATION = "payglue_backend.config.asgi.application"

def _build_database_settings() -> dict[str, dict[str, object]]:
    database_url = os.environ.get("DATABASE_URL")
    if database_url:
        parsed = urlparse(database_url)
        if parsed.scheme in {"postgres", "postgresql"}:
            return {
                "default": {
                    "ENGINE": "django.db.backends.postgresql",
                    "NAME": parsed.path.lstrip("/"),
                    "USER": parsed.username or "",
                    "PASSWORD": parsed.password or "",
                    "HOST": parsed.hostname or "localhost",
                    "PORT": str(parsed.port or 5432),
                }
            }
        if parsed.scheme == "sqlite":
            return {
                "default": {
                    "ENGINE": "django.db.backends.sqlite3",
                    "NAME": parsed.path,
                }
            }

    pg_name = os.environ.get("PGDATABASE") or os.environ.get("POSTGRES_DB")
    if pg_name:
        return {
            "default": {
                "ENGINE": "django.db.backends.postgresql",
                "NAME": pg_name,
                "USER": os.environ.get("PGUSER")
                or os.environ.get("POSTGRES_USER")
                or "postgres",
                "PASSWORD": os.environ.get("PGPASSWORD")
                or os.environ.get("POSTGRES_PASSWORD")
                or "postgres",
                "HOST": os.environ.get("PGHOST") or "localhost",
                "PORT": os.environ.get("PGPORT") or "5432",
            }
        }

    return {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }


DATABASES = _build_database_settings()

PUBLIC_SCHEMA_NAME = "public"


def _parse_webhook_endpoint_tokens() -> dict[str, dict[str, str]]:
    raw = os.environ.get("WEBHOOK_ENDPOINT_TOKENS", "")
    if not raw:
        return {}

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return {}

    if not isinstance(parsed, dict):
        return {}

    valid: dict[str, dict[str, str]] = {}
    for tenant_slug, providers in parsed.items():
        if not isinstance(tenant_slug, str) or not isinstance(providers, dict):
            continue
        provider_tokens: dict[str, str] = {}
        for provider, token in providers.items():
            if isinstance(provider, str) and isinstance(token, str) and token:
                provider_tokens[provider] = token
        if provider_tokens:
            valid[tenant_slug] = provider_tokens

    return valid


WEBHOOK_ENDPOINT_TOKEN = os.environ.get("WEBHOOK_ENDPOINT_TOKEN")
WEBHOOK_ENDPOINT_TOKENS = _parse_webhook_endpoint_tokens()
WEBHOOK_ALLOW_GLOBAL_ENDPOINT_TOKEN = (
    os.environ.get("WEBHOOK_ALLOW_GLOBAL_ENDPOINT_TOKEN", "0") == "1"
)
# Signs the tokens local accounts get. Empty means the Django secret key, which
# is one less thing to configure, and rotating that invalidating every token is
# the behaviour you would want anyway.
LOCAL_AUTH_JWT_SECRET = os.environ.get("LOCAL_AUTH_JWT_SECRET", "")
LOCAL_AUTH_TOKEN_TTL_HOURS = int(os.environ.get("LOCAL_AUTH_TOKEN_TTL_HOURS", "12"))

# Applies only to passwords chosen on this server. Django's standard four,
# which is a better answer than a rule invented here: they reject the password
# that is the email address, the one that is eight digits, and the twenty
# thousand that appear in every leak.
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
        "OPTIONS": {"user_attributes": ("email",)},
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 10},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# Transactional email via Resend's HTTPS API -- see PG-182/PG-202.
# NOT SMTP: found live that Railway blocks outbound SMTP (25/465/587), so
# smtp.resend.com never connected -- socket.connect() blocked until gunicorn's
# worker timeout killed the request, and no mail ever reached Resend. The REST
# API is plain HTTPS/443 and works. RESEND_API_KEY stays the credential.
EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND", "payglue_backend.core.email_backend.ResendAPIEmailBackend"
)
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")

# When set, the mail backend rewrites every recipient to this one address.
# Meant for staging, where seeded accounts carry invented addresses: the nightly
# cron would otherwise send lifecycle mail to them, and the bounces would land
# on your sending reputation and hurt real customer mail. Empty in production,
# and it must stay that way.
EMAIL_REDIRECT_TO = os.environ.get("EMAIL_REDIRECT_TO", "")
# The sender every customer-facing email goes out as. No default belonging to
# anyone: an installation that does not set this would otherwise send from a
# domain it does not own, which fails the mail provider's domain check anyway
# and puts somebody else's address in front of its customers.
# Prefer a real inbox over a no-reply one. The onboarding copy asks people to
# hit reply, and a no-reply sender quietly contradicts that.
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "PayGlue <noreply@localhost>")
# Sender for pure system notices, where a reply has no human meaning. Falls back
# to the address above rather than carrying a second literal, so configuring one
# address is already correct here too.
SYSTEM_NOTICE_FROM_EMAIL = (
    os.environ.get("SYSTEM_NOTICE_FROM_EMAIL", "").strip() or DEFAULT_FROM_EMAIL
)
# Where internal operational notices go: a subscription status this backend
# cannot classify, a support request, an account deletion. Empty by default,
# because these notices carry customer email addresses and a default would mail
# one installation's customer data to whoever owns that address. Unset simply
# means the notices are skipped.
INTERNAL_ADMIN_EMAIL = os.environ.get("INTERNAL_ADMIN_EMAIL", "")

# PG-194 (GDPR): webhook event logs (which hold end-customer PII in the raw
# provider payload) and public audit events are auto-purged after this many
# days by the purge_expired_logs command. The dashboard's Events page shows a
# matching notice. Env-overridable, but keep it aligned with the notice copy.
LOG_RETENTION_DAYS = int(os.environ.get("LOG_RETENTION_DAYS", "90"))
# Data minimisation: raw provider payloads (PII) on PROCESSED webhook events
# are scrubbed after this shorter window -- they're never re-read once an event
# is terminally processed. See purge_expired_logs.
PAYLOAD_RAW_RETENTION_DAYS = int(os.environ.get("PAYLOAD_RAW_RETENTION_DAYS", "7"))
# Where this installation is reachable from the outside (PG-238).
#
# PUBLIC_API_BASE_URL is this backend's public origin. It shows up in webhook
# URLs handed to payment providers, which have to be reachable from their
# servers, so it cannot be derived from an incoming request: behind a proxy the
# request host is the internal one. Empty falls back to the request origin,
# which is right for a plain single-host install.
#
# PUBLIC_APP_BASE_URL is where the dashboard lives. It appears in emails, which
# are sent from cron jobs where no request exists at all, so there is nothing to
# derive it from. Empty means links are left out rather than pointed somewhere
# wrong.
#
# The embedded scripts (paywall.js, button.js, pricing-table.js) need neither
# setting: they read their origin from their own script tag, so whoever served
# the file is the backend they talk to.
PUBLIC_API_BASE_URL = os.environ.get("PUBLIC_API_BASE_URL", "").strip().rstrip("/")
PUBLIC_APP_BASE_URL = os.environ.get("PUBLIC_APP_BASE_URL", "").strip().rstrip("/")

# "local" for trying things out on your own computer, "server" for everything
# else. Empty means PUBLIC_APP_BASE_URL decides: localhost is local.
INSTALLATION_MODE = os.environ.get("INSTALLATION_MODE", "").strip().lower()
# Both empty in normal use. For development, or a mirror inside a closed
# network. The defaults are in installation/licence.py and updates.py.
LICENCE_SERVICE_URL = os.environ.get("LICENCE_SERVICE_URL", "").strip().rstrip("/")
UPDATE_FEED_URL = os.environ.get("UPDATE_FEED_URL", "").strip()

def _parse_provider_credentials() -> dict[str, dict[str, dict[str, str]]]:
    raw = os.environ.get("PROVIDER_CREDENTIALS", "")
    if not raw:
        return {}

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return {}

    if not isinstance(parsed, dict):
        return {}

    result: dict[str, dict[str, dict[str, str]]] = {}
    for tenant_slug, providers in parsed.items():
        if not isinstance(tenant_slug, str) or not isinstance(providers, dict):
            continue

        normalized_providers: dict[str, dict[str, str]] = {}
        for provider_key, credentials in providers.items():
            if not isinstance(provider_key, str) or not isinstance(credentials, dict):
                continue

            normalized_credentials = {
                key: value
                for key, value in credentials.items()
                if isinstance(key, str) and isinstance(value, str) and value
            }
            if normalized_credentials:
                normalized_providers[provider_key] = normalized_credentials

        if normalized_providers:
            result[tenant_slug] = normalized_providers

    return result


PROVIDER_CREDENTIALS = _parse_provider_credentials()
PROVIDER_CREDENTIALS_ALLOW_WILDCARD = (
    os.environ.get("PROVIDER_CREDENTIALS_ALLOW_WILDCARD", "0") == "1"
)
FIRESTORE_CREDENTIALS_ENABLED = (
    os.environ.get("FIRESTORE_CREDENTIALS_ENABLED", "0") == "1"
)
FIRESTORE_CREDENTIALS_COLLECTION = os.environ.get(
    "FIRESTORE_CREDENTIALS_COLLECTION", "tenant_provider_credentials"
)
CREDENTIAL_ENCRYPTION_KEY = os.environ.get("CREDENTIAL_ENCRYPTION_KEY", "")
# What the compose file up to 1.x used when no key was set. It is public, so it
# protects nothing. It may only be used to read old values, as the previous key.
_PUBLIC_ENCRYPTION_KEY = "bWFzdGVya2V5Zm9ybG9jYWxkZXZlbG9wbWVudG9ubHk="
if CREDENTIAL_ENCRYPTION_KEY == _PUBLIC_ENCRYPTION_KEY and not (DEBUG or _running_tests):
    raise RuntimeError(
        "CREDENTIAL_ENCRYPTION_KEY is the public key from the compose file of version 1. "
        'Run "sh scripts/create-env.sh", it creates your own and keeps the old one for reading.'
    )
# Only set while the key is being changed: the old key(s), comma separated,
# used for reading until rotate_credential_key has re-encrypted everything.
CREDENTIAL_ENCRYPTION_KEY_PREVIOUS = [
    k.strip()
    for k in os.environ.get("CREDENTIAL_ENCRYPTION_KEY_PREVIOUS", "").split(",")
    if k.strip()
]
INTERNAL_API_SECRET = os.environ.get("INTERNAL_API_SECRET", "")
DB_CREDENTIALS_ENABLED = os.environ.get("DB_CREDENTIALS_ENABLED", "1") == "1"
WEBHOOK_MAX_BODY_BYTES = int(os.environ.get("WEBHOOK_MAX_BODY_BYTES", "65536"))
WEBHOOK_HEADER_MAX_CHARS = int(os.environ.get("WEBHOOK_HEADER_MAX_CHARS", "512"))
WEBHOOK_PROCESSING_TIMEOUT_SECONDS = int(
    os.environ.get("WEBHOOK_PROCESSING_TIMEOUT_SECONDS", "900")
)

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True


RUNNING_TESTS = any("pytest" in arg for arg in sys.argv)
CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://localhost:6379/0")
CELERY_RESULT_BACKEND = os.environ.get(
    "CELERY_RESULT_BACKEND", "redis://localhost:6379/1"
)
CELERY_TASK_ALWAYS_EAGER = (
    os.environ.get("CELERY_TASK_ALWAYS_EAGER", "1" if RUNNING_TESTS else "0") == "1"
)
CELERY_TASK_EAGER_PROPAGATES = (
    os.environ.get("CELERY_TASK_EAGER_PROPAGATES", "1" if RUNNING_TESTS else "0") == "1"
)

REST_FRAMEWORK = {
    # JSON only. The browsable pages need templates this backend does not load,
    # so opening an API address in a browser ended in a server error.
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_THROTTLE_CLASSES": [
        "payglue_backend.http.throttling.DynamicScopedRateThrottle"
    ],
    "DEFAULT_THROTTLE_RATES": {
        "auth_session": os.environ.get("DRF_THROTTLE_AUTH_SESSION", "60/minute"),
        "webhook_ingest": os.environ.get("DRF_THROTTLE_WEBHOOK_INGEST", "120/minute"),
        "integration_credentials_write": os.environ.get(
            "DRF_THROTTLE_INTEGRATION_CREDENTIALS_WRITE", "30/minute"
        ),
        "integration_health": os.environ.get(
            "DRF_THROTTLE_INTEGRATION_HEALTH", "20/minute"
        ),
        "paywall_check": os.environ.get("DRF_THROTTLE_PAYWALL_CHECK", "60/minute"),
        # PG-203: step-up. Tight on purpose -- these gate destructive actions,
        # and the request leg also sends mail, so it must not be a free
        # mail-flooding lever pointed at somebody's inbox.
        "auth_step_up_request": os.environ.get("DRF_THROTTLE_AUTH_STEP_UP_REQUEST", "5/minute"),
        "auth_step_up_verify": os.environ.get("DRF_THROTTLE_AUTH_STEP_UP_VERIFY", "10/minute"),
        # Local sign-in. The only endpoint here where guessing repeatedly
        # gets you in, so it is the tightest of the lot. The reset leg sends
        # mail and is capped harder still.
        "auth_local_token": os.environ.get("DRF_THROTTLE_AUTH_LOCAL_TOKEN", "10/minute"),
        "auth_local_password_reset": os.environ.get(
            "DRF_THROTTLE_AUTH_LOCAL_PASSWORD_RESET", "5/minute"
        ),
        "auth_local_bootstrap": os.environ.get(
            "DRF_THROTTLE_AUTH_LOCAL_BOOTSTRAP", "10/minute"
        ),
        # Both ask a server outside this installation.
        "licence": os.environ.get("DRF_THROTTLE_LICENCE", "60/minute"),
        "installation_system": os.environ.get("DRF_THROTTLE_INSTALLATION_SYSTEM", "60/minute"),
        "installation_test_mail": os.environ.get("DRF_THROTTLE_INSTALLATION_TEST_MAIL", "5/minute"),
        "update_check": os.environ.get("DRF_THROTTLE_UPDATE_CHECK", "20/minute"),
    },
}

# Unhandled exceptions must always be visible in production logs -- Django's
# own DEFAULT_LOGGING gates its console handler behind require_debug_true,
# so with DEBUG=False (correct for prod) every unhandled exception (and any
# of our own logger.exception()/logger.error() calls) was silently dropped,
# not even reaching stdout/stderr. Found this the hard way debugging a
# Cloudflare 502 with zero trace anywhere (PG-150 follow-up).
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": "INFO",
    },
    "loggers": {
        "django": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        "django.request": {
            "handlers": ["console"],
            "level": "ERROR",
            "propagate": False,
        },
    },
}
