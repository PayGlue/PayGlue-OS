<p align="center">
  <img src=".github/assets/logo.svg" alt="PayGlue" width="120" />
</p>

<h1 align="center">PayGlue-OS</h1>

<p align="center"><b>Sell Ghost memberships with your payment provider, not just Stripe.</b></p>

<p align="center">
  <a href="https://github.com/PayGlue/PayGlue-OS/releases"><img src="https://img.shields.io/github/v/release/PayGlue/PayGlue-OS" alt="Latest release"></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/license-BUSL--1.1-blue" alt="License: BUSL 1.1"></a>
  <img src="https://img.shields.io/badge/python-3.13+-3776AB?logo=python&logoColor=white" alt="Python 3.13+">
  <img src="https://img.shields.io/badge/vue-3-42b883?logo=vuedotjs&logoColor=white" alt="Vue 3">
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen" alt="PRs welcome"></a>
</p>

---
<img width="1280" height="640" alt="PayGlue: sell Ghost memberships with your payment provider" src=".github/assets/social-preview.jpg" />

## 📝 The Story

I run a several german Ghost blogs and wanted to accept payments through LemonSqueezy, not Stripe. Ghost said no. So I built PayGlue: a relay that receives signed webhooks from your payment provider and syncs membership state into Ghost via the Admin API. Someone pays, they get access. Someone cancels, access is revoked. No Ghost code changes, no manual syncing, no spreadsheet of shame.

**Nine providers, one relay:** Polar · PayPal · Gumroad · Paddle · Ko-fi · Creem · Patreon · Dodo Payments · Digistore24

Your existing Stripe setup stays untouched. PayGlue runs next to it and only covers what Ghost can't do natively.

> **Status:** Open beta. This is the core of [payglue.io](https://payglue.io): everything between a purchase and a Ghost membership, for running it yourself. The billing, support and account services around the hosted product are not part of it. Rather not run it yourself? The hosted version does that for you. See the [changelog](CHANGELOG.md) for what changed.

## 🎬 The whole product in one minute

A purchase at your payment provider, a member in Ghost. That is the whole product, and the trailer shows it in just over a minute:

[**PayGlue: Sell Ghost memberships with your payment provider**](https://youtu.be/axwlkoaE_PU)

## 👀 See it running before you clone anything

The best pitch is a working paywall. All of these are live on PayGlue (yes, we eat our own dog food, it pays our bills):

| Try it | What you'll see |
| --- | --- |
| [The paywall on our own blog](https://blog.payglue.io/how-this-blog-runs-with-a-payglue-paywall/) | Content gating on a real Ghost site, no Stripe connected |
| [A full pricing table inside a Ghost post](https://blog.payglue.io/what-a-full-pricing-table-looks-like-when-it-talks-to-ghost/) | Embedded table with live sandbox checkout |
| [Embedded payment buttons](https://blog.payglue.io/three-buttons-one-dashboard-how-we-embed-payment-links-in-this-blog/) | Three buttons, one dashboard |
| [A production German tech blog](https://go.payglue.io/membership) | PayGlue in the wild, real members, real money |

## ⚙️ How it works

```
Customer pays  →  Provider sends signed webhook  →  PayGlue verifies signature
              →  Maps product to Ghost tier      →  Ghost Admin API updates the member
```

1. Customer buys through any supported provider
2. Provider sends a signed webhook to PayGlue
3. PayGlue verifies the cryptographic signature (HMAC or RSA depending on provider) and maps the product to a Ghost membership tier
4. Ghost Admin API creates or updates the member automatically

<p align="center">
  <img width="720" height="426" alt="demo" src="https://github.com/user-attachments/assets/06969d9b-2165-4881-8301-f13a4322d435" alt="PayGlue Dashboard" />
</p>

<p align="center">
  <img src=".github/assets/paywall-blog.png" alt="Embedded paywall and pricing table on a live Ghost blog" width="720" />
</p>

<p align="center">
  <img src=".github/assets/ghost-memberview.png" alt="The synced member as it appears in Ghost Admin" width="720" />
</p>

## 🚀 Quickstart (self-hosting)

Self-hosting is free for one publication per installation. You need Docker, a running Ghost instance, an account with at least one payment provider, and about one coffee's worth of time. **No external account is required to sign in**: the installation keeps its own accounts.

```bash
git clone https://github.com/PayGlue/PayGlue-OS.git
cd PayGlue-OS
sh scripts/create-env.sh
docker compose up -d --build
```

The script creates `.env` with keys of your own. Keep a copy of that file. Then open the dashboard at `http://localhost:5173`. On first run a setup of five short steps asks where PayGlue runs, creates your account, sets up email and connects your first publication (Ghost URL + Admin API key). After that, connect a provider and map your products to Ghost tiers.

**On a server** with a domain that points to it, the second line changes and PayGlue gets its own certificate:

```bash
sh scripts/create-env.sh pay.your-domain.com --https
```

Leave out `--https` if you have a reverse proxy already and point it at port 5173. [SETUP.md](SETUP.md#on-a-server) has the details, including updates and backups. **Coming from version 1?** Read [Updating from version 1](SETUP.md#updating-from-version-1) first.

<img width="1514" height="1474" alt="selfhost-onboarding" src="https://github.com/user-attachments/assets/ebb59614-9b61-46d7-b77b-8c63767e5fae" />


That first-run screen appears only while the installation has no account. Once one exists, the address shows the normal sign-in page and there is no way back in except by invitation, which is checked on the server rather than in the browser.

The complete walkthrough, including per-provider setup, outgoing mail, and recommended services for Postgres/Redis/deployment, lives in **[SETUP.md](SETUP.md)**. The documentation for your own installation is at **[docs.payglue.io](https://docs.payglue.io/hc/en/collections/14-payglue-os)**, next to the walkthroughs for each payment provider.

<details>
<summary><b>Stack at a glance</b></summary>

| Layer | Technology |
| --- | --- |
| Frontend | Vue 3 + TypeScript, served by Caddy |
| Backend | Django + Celery, Python 3.13+ |
| Auth | Accounts kept by the installation |
| Database | PostgreSQL |
| Queue / Cache | Redis |
| Public address | Caddy included, any reverse proxy with HTTPS, or the Cloudflare Worker |

No hard dependency on any specific cloud provider. Docker Compose brings up everything, on your computer and on a server.

</details>

<details>
<summary><b>Webhook smoke test</b></summary>

Take the webhook address from **Connections > Polar** in the dashboard.

```bash
curl -i -X POST "https://pay.your-domain.com/webhooks/polar?tenant=your-publication&key=your-key" \
  -H "Content-Type: application/json" \
  -d '{"type":"order.paid","data":{"customer":{"email":"test@example.com"}}}'
# Expected: 202 Accepted
```

The event is stored, and then refused because it is not signed. No member is created.

</details>

## 🔌 Provider status

Live: **Polar, PayPal, Gumroad, Paddle, Ko-fi, Creem, Patreon, Dodo Payments, Digistore24.** Each ships with encrypted credential storage, health checks, webhook signature verification, and product autofetch.

<p align="center">
  <img src=".github/assets/provider-config.png" alt="Configuring a payment provider in the PayGlue dashboard" width="720" />
</p>

Missing yours? [Open a discussion](https://github.com/PayGlue/PayGlue-OS/discussions). Provider order is largely decided by who asks, so ask.

## 🔐 Security

Two-layer model for inbound webhooks: a URL endpoint token for proxy authentication, plus per-provider cryptographic signature verification (for example HMAC-SHA256 for Polar, RSA-SHA256 for PayPal). Credentials are encrypted at rest (AES-128-CBC with HMAC-SHA256). Boring by design, this thing sits next to your revenue.

Full architecture and vulnerability disclosure process: [SECURITY.md](SECURITY.md)

<p align="center">
  <img src=".github/assets/ghost-connection.png" alt="Connecting a Ghost site in the PayGlue dashboard" width="720" />
</p>

## 🤝 Contributing

Contributions are welcome and rewarded, and we mean the second part literally. New provider adapters live in `backend/src/payglue_backend/webhooks/adapters/`, the Polar adapter is the cleanest reference to follow. Contributors who want to run PayGlue on their own Ghost site using our infrastructure get a goodie.

Workflow, branch naming, and PR conventions: [CONTRIBUTING.md](CONTRIBUTING.md) · Reach out: team@payglue.io

## 🥚 One more thing

Somewhere in this source code hides a small thank-you for people who actually read it. First finders win. No hints. Happy hunting.

## 📄 License

Business Source License 1.1, converting to Apache 2.0 four years after each version's release. Self-hosting is free for one publication per installation. Offering PayGlue as a managed service to others requires a commercial license. Details: [LICENSE.md](LICENSE.md)
