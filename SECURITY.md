# Security Manifest

Our security manifest: [payglue.io/security](https://payglue.io/security)

## Reporting a Vulnerability

If you discover a security vulnerability, please do **not** open a public GitHub issue.

You have two options:

**Email** — send a report to [team@payglue.io](mailto:team@payglue.io) with:
- A description of the vulnerability
- Steps to reproduce
- Potential impact

**GitHub Security Advisory** — open a [private advisory](../../security/advisories/new) directly in this repository. This creates a private fork where we can collaborate on a fix before public disclosure.

We aim to respond within 24 hours and will keep you updated as we work on a fix.

---

## Security Architecture

### Webhook Endpoint Authentication

PayGlue uses a two-layer security model for inbound webhooks:

**Layer 1 — URL endpoint token**

Each webhook URL contains a secret token:
```
/t/{tenant}/webhooks/{provider}/{token}/
```

Every publication has its own token, shown in the dashboard as part of the webhook address (`/webhooks/{provider}?tenant={tenant}&key={token}`, which leads to the same place). A request with the wrong token is answered with 404 and nothing is stored.

**`WEBHOOK_ALLOW_GLOBAL_ENDPOINT_TOKEN`**

Older versions used one shared token for all publications. With this setting on, `WEBHOOK_ENDPOINT_TOKEN` is still accepted next to the publication's own token, for webhook addresses that were set up back then. A new installation can turn it off.

**Layer 2 — Provider HMAC signature verification**

Every webhook payload is cryptographically verified against the payment provider's signature before any action is taken:

| Provider | Mechanism |
|---|---|
| Polar | HMAC-SHA256 over raw body, verified against stored webhook secret |
| PayPal | RSA-SHA256 via PayPal's `verify-webhook-signature` API |
| Digistore24 | SHA-512 over the sorted fields and a passphrase PayGlue sets when it creates the IPN connection |

A forged or replayed webhook that does not pass provider signature verification is rejected before any Ghost membership action occurs. The endpoint token alone is not sufficient to inject fake payment events.

### Credential Storage

Payment provider credentials (API keys, webhook secrets) are encrypted at rest using a `CREDENTIAL_ENCRYPTION_KEY` before being written to the database. The encryption key is an environment variable and is never stored in the database.

### Internal API

There is no internal credential lookup endpoint exposed over HTTP. Credential access happens in-process within the Django backend only.

### Authentication

Accounts live in the installation's own database. Passwords are hashed by Django, and signing in returns a short-lived signed token. Changing a password retires every token issued before it. The first account can be created only while there is none, everyone else needs an invitation. Deleting an account and handing a publication to a new owner ask for a code sent by email. Cross-tenant access is prevented by tenant-scoped permission classes on every view.

---

## Known Design Decisions

| Decision | Reason |
|---|---|
| Webhook addresses contain a token | Tells publications apart and keeps strangers out before the signature is checked |
| `DJANGO_DEBUG` must be `0` in production | Debug mode exposes internal stack traces; always set to `0` in deployed environments |
