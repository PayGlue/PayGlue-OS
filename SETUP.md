# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md

# Setup Guide

Step-by-step instructions for running PayGlue OS on your own server and for connecting Ghost and your payment providers.

---

## Contents

- [On a server](#on-a-server)
- [Updates and backups](#updates-and-backups)
- [Updating from version 1](#updating-from-version-1)
- [Signing in](#signing-in)
- [Publications](#publications)
- [Infrastructure overview](#infrastructure-overview)
- [Ghost connection](#ghost-connection)
- [Polar](#polar)
- [PayPal](#paypal)
- [Cloudflare Worker proxy](#cloudflare-worker-proxy)

---

## On a server

You need a server with Docker, 2 GB of memory for the build, and a domain or
subdomain whose DNS entry points to it.

```bash
git clone https://github.com/PayGlue/PayGlue-OS.git
cd PayGlue-OS
sh scripts/create-env.sh pay.your-domain.com --https
docker compose up -d --build
```

Open `https://pay.your-domain.com` right away and go through the setup. The first
account created is the administrator, whoever creates it.

One address serves everything: the dashboard, the API, the webhooks of your
payment providers and the scripts your Ghost site loads. The database and the
queue have no port on the server at all.

### With your own reverse proxy

Leave out `--https`. PayGlue then listens on `127.0.0.1:5173`, for that machine
only. Send the whole domain there, without picking paths. For nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:5173;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

For Caddy, `reverse_proxy 127.0.0.1:5173` is all it takes. If the proxy runs on
another machine, set `BIND_ADDRESS` in `.env` to the private address of this one.

### Try it

```bash
curl https://pay.your-domain.com/health
```

answers with `"status": "ok"` when the database, the queue and the worker are
running. If the answer is a web page, your proxy sends the request to something
else, and webhooks would not arrive either.

### Webhooks on your own computer

A payment provider cannot reach `localhost`. To test a real purchase before you
have a server, open a tunnel, for example with
[Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/):

```bash
cloudflared tunnel --url http://localhost:5173
```

It prints an address like `https://some-words.trycloudflare.com`. Give the provider
the webhook address from the dashboard, with the address of the tunnel in place of
`http://localhost:5173`. The tunnel is public while it runs and gets a new address
every time, so stop it when you are done testing.

PayGlue enters the address at Gumroad and Digistore24 itself. Before you connect
one of these two, set `PUBLIC_API_BASE_URL` in `.env` to the address of the tunnel
and run `docker compose up -d`.

---

## Updates and backups

```bash
git pull
docker compose up -d --build
```

The database is brought up to date on start. Make a backup first:

```bash
docker compose exec -T postgres pg_dump -U postgres ghost_glue > payglue.sql
```

A backup is only complete with your `.env`. It holds the key the stored
credentials are encrypted with, and nobody can recover it for you.

---

## Updating from version 1

The compose file of version 1 started development servers. That one is now
`docker-compose.dev.yml`, and `docker-compose.yml` is made for real use. Your
data stays where it is, as long as you update in the same folder.

```bash
docker compose exec -T postgres pg_dump -U postgres ghost_glue > payglue-v1.sql
docker compose down
git pull
sh scripts/create-env.sh
docker compose up -d --build
```

On a server, add your domain to the script as described above.

What is different:

- **Keys.** PayGlue does not start with a key everybody knows any more. Version 1
  used one from the compose file if `CREDENTIAL_ENCRYPTION_KEY` was empty. The
  script creates your own and tells you if you have to move stored credentials to
  it. Everybody signs in again once.
- **Ports.** Everything is on port 5173, and only this machine reaches it. Port
  8000 is gone. If a reverse proxy or a webhook address points there, send it to
  5173. The addresses themselves stay the same.
- **The database is closed.** Up to 1.0.10 the ports of Postgres and Redis were
  open on every network interface, with a well known password or none. If your server was
  reachable from the internet without a firewall in front of Docker, create new
  API keys in Ghost and at your payment providers, and change your password.
- **Accounts.** Installations with Supabase sign-in: see
  [below](#coming-from-an-installation-with-supabase-sign-in).

---

## Signing in

The first time you open the dashboard, a short setup takes you through five
steps:

1. **Where PayGlue runs**: on your own computer to try it out, or on a server,
   and the address of the dashboard. Links in mails point there.
2. **Your account.** Accounts live in your installation, there is nothing to sign
   up for anywhere else. The first account is the administrator.
3. **Email**: SMTP, Resend or Brevo, with a test mail. Or later.
4. **Notices**: who hears about problems, and whether a daily summary goes out.
5. **Your first publication**: its name, the address of your Ghost and an Admin
   API key. You can skip this one.

If you close the page, it goes on where you stopped. Everything except the
account can be changed later under **Settings > System**.

Creating the first account closes for good the moment one exists. The check for
that is a count of the rows in your database, not a flag the browser sends. An
installation that faces the internet with an open registration endpoint is the
easiest way there is to lose it, so there is no way to reopen that step short of
emptying the table yourself.

Everyone after the first person arrives by invitation: they get an email with a
link to set their password.

### Outgoing mail

Invitations, password links, alerts about failed deliveries, and the codes that
confirm a change of ownership or a deleted account all go out by email. Your
readers never get mail from PayGlue, Ghost sends theirs.

The setup asks how to send it, and **Settings > System** changes it later. The
password or API key is stored encrypted. Many hosting providers block outgoing
SMTP. Resend and Brevo use HTTPS and work there too.

If you keep your configuration in the environment, `.env.example` lists the
variables. What is saved in the dashboard wins over them. To try things out
without a mail account, set
`EMAIL_BACKEND=payglue_backend.core.console_email.PlainConsoleEmailBackend`.
Mails then show up in the log, links included: `docker compose logs web celery`.

### Nightly jobs and the daily summary

The worker in the compose file runs them: it is started with `--beat`. Only one
worker may be, otherwise they run twice. If you have a scheduler of your own,
leave `--beat` out and run `python manage.py run_nightly_jobs` from there once a
night. The daily summary needs `--beat`.

Without working mail, a forgotten password can still be replaced on the server:

```bash
docker compose exec web python manage.py set_account_password you@example.com
```

### Passwords

Passwords are checked against Django's standard validators. At least ten
characters, not entirely numeric, not too close to your email address, and not
one of the twenty thousand that appear in every leak.

### Coming from an installation with Supabase sign-in

Version 2.0 signs people in with the accounts it keeps itself. Your
publications, connections and team stay as they are. Nobody has a password here
yet, so everyone opens **Forgot your password?** once and sets one through the
link in the mail, or you set the first one on the server with the command above.

---

## Publications

An installation starts as the Community edition: one publication, free, with
every feature. The limit counts publications, nothing inside them:
products, members, team and deliveries are not limited. An installation that
already has more keeps all of them running, it only cannot add another one.

More publications need a licence, Growth for up to 5 or Agency without a limit.
It is the same software, so there is nothing to reinstall. **Editions** in the
dashboard has the offers, and the account that set up the installation can buy
one or enter a key there. An installation at `localhost` counts as a local one
and stays at one. If your server is reached under such an address, set
`INSTALLATION_MODE=server`.

### What leaves your server

- **Without a licence**, nothing is sent to us.
- **With a licence**, `license.payglue.io` is asked when the end date is reached,
  before another publication is added and when somebody opens **Editions**. It gets the key and a random
  installation id. Buying also sends the edition and the address of your
  dashboard, so the checkout can bring you back. Moving a key from another
  installation also sends the email address it was bought with.
- **The update check** reads the public releases of this repository from GitHub,
  at most once a day and only when somebody opens the dashboard. It sends nothing
  about your installation and never installs anything. The switch is in the
  release history, behind the logo.

When a licence ends, nothing is switched off. Every publication keeps running,
you only cannot add another one until it is renewed.

---

## Infrastructure overview

The compose file brings everything along. To host the parts yourself, PayGlue
needs these three:

| Component | Purpose | Recommended options |
|---|---|---|
| PostgreSQL | Main database | Neon (free tier), Supabase (free tier), Railway, self-hosted |
| Redis | Celery task queue and cache | Upstash (free tier), Railway, self-hosted |
| Backend host | Runs Django + Celery | Railway, Render, Fly.io, any VPS with Docker |

On such hosting, set the variables from the last section of `.env.example`. The
dashboard is a static site (`npm run build` in `frontend`, with
`VITE_API_BASE_URL` set to the address of the backend).

### Deployment tips

**Railway** is the fastest path if you want everything managed: connect the repo, set environment variables, and Railway handles builds, restarts, and zero-downtime deploys. Add a Redis and Postgres service in the same project.

**Render** is a strong alternative. Free tier works for low-traffic self-hosted setups; paid plans add background workers (needed for Celery).

**Fly.io** gives you more control over regions and is well-suited if you want your backend close to your Ghost instance geographically.

**VPS (Hetzner, DigitalOcean, Contabo, etc.)** is the most private option. Run everything with Docker Compose, see [On a server](#on-a-server). You manage updates and restarts yourself, but nothing runs on someone else's platform.

---

## Ghost connection

### What you need

- A self-hosted Ghost instance (any version)
- Ghost Admin API key (created in Ghost Admin under Integrations)
- The web address of that Ghost. PayGlue refuses `localhost` and every name that
  leads to a private address. If your Ghost runs in the same private network,
  add its host name to `GHOST_PRIVATE_HOSTS`.

### Steps

1. In Ghost Admin, go to **Settings > Integrations > Add custom integration**
2. Give it a name (e.g. "PayGlue") and copy the **Admin API key**
3. In the PayGlue dashboard, open **Connections > Ghost CMS**
4. Enter your Ghost site URL (e.g. `https://yourblog.com`) and the Admin API key
5. Save, then click **Run health check**. PayGlue checks that it can reach your Ghost site with the key

### Install the header script

PayGlue needs a small script tag in your Ghost theme's `<head>`. Go to **Features > Header Script** in the PayGlue dashboard to get your snippet, then add it to your Ghost theme via **Ghost Admin > Settings > Code injection > Site header**.

---

## Polar

### What you need

- A Polar account at [polar.sh](https://polar.sh)
- An organization with at least one product or subscription plan

### Steps

1. In Polar, go to **Settings > Preferences > Developers** and create a new API token
   - Set expiration to **Never**
   - Required scopes: `products:read`, `orders:read`, `subscriptions:read`
2. In Polar, go to **Webhooks** and create a new endpoint
   - URL: the webhook URL shown in the PayGlue dashboard under **Connections > Polar**
   - Events to enable: `order.paid`, `subscription.created`, `subscription.updated`, `subscription.revoked`
   - Copy the **webhook secret**
3. In the PayGlue dashboard, open **Connections > Polar**
4. Enter your API token and webhook secret, then save
5. Go to **Analytics > Product Mapping** and map each Polar product to a Ghost membership tier

---

## PayPal

### What you need

- A **PayPal Business account** (personal accounts are not supported)
- Live credentials only (PayPal sandbox events cannot be cryptographically verified)
- A subscription plan created in the PayPal dashboard (PayPal does not support one-time product purchases through PayGlue)

### Steps

1. Go to [developer.paypal.com](https://developer.paypal.com) and log in with your Business account
2. Under **My Apps & Credentials**, switch to **Live** (not Sandbox) and create a new app
   - Copy the **Client ID** and **Client Secret**
3. In the PayGlue dashboard, open **Connections > PayPal**
4. Enter your Client ID and Client Secret, then save
5. PayGlue generates a webhook URL. Copy it
6. Back in the PayPal developer dashboard, go to your app and add the webhook URL
   - Events to enable: `BILLING.SUBSCRIPTION.ACTIVATED`, `BILLING.SUBSCRIPTION.CANCELLED`, `BILLING.SUBSCRIPTION.EXPIRED`
   - Copy the **Webhook ID** shown after saving
7. Enter the Webhook ID in the PayGlue dashboard and save
8. Go to **Analytics > Product Mapping** and map each PayPal subscription plan to a Ghost membership tier

> Customers must have a PayPal account to subscribe. PayPal is a payment processor, not a product platform. Buyers complete checkout at `paypal.com` and are redirected back afterward.

---

## Cloudflare Worker proxy

Optional, and not needed with the compose file. If the backend is hosted apart from
the dashboard, payment providers need a public address for it, and any reverse
proxy with HTTPS gives them one. Put that address into
`PUBLIC_API_BASE_URL` for the backend and `VITE_PUBLIC_API_BASE_URL` for the
dashboard, so the webhook addresses it shows are the ones providers can reach.

If your domain is on Cloudflare already, the Worker in this repository can take
that part: it answers at `api.your-domain.com` and passes requests on to your
backend.

### What you need

- A Cloudflare account with your domain added
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/) installed (`npm install -g wrangler`)

### Steps

1. Clone the repo and navigate to the Worker directory:
   ```bash
   cd workers/api-proxy
   ```

2. Edit `wrangler.toml` with your values:
   ```toml
   [vars]
   RAILWAY_BACKEND_URL = "https://your-backend.example.com"

   [[routes]]
   pattern = "api.your-domain.com/*"
   zone_name = "your-domain.com"
   ```

3. Deploy:
   ```bash
   wrangler deploy
   ```

Only if a payment provider still calls an address without `key=` in it, from an
older version: run `wrangler secret put WEBHOOK_ENDPOINT_TOKEN`, and set
`WEBHOOK_ENDPOINT_TOKEN` to the same value and
`WEBHOOK_ALLOW_GLOBAL_ENDPOINT_TOKEN=1` in the environment of your backend.

### How the proxy works

Webhooks, the API and the embed scripts are passed on to your backend as they
arrive. Every publication has its own key in its webhook address, and the
backend checks it. `WEBHOOK_ENDPOINT_TOKEN` is only for addresses from older
versions, which carry no key yet.
