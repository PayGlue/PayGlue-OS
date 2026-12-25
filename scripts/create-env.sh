#!/bin/sh
# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
#
# Creates .env with keys of your own, or adds what is missing in an existing one.
# Values you have set stay as they are. Safe to run again.
#
#   sh scripts/create-env.sh                              on your own computer
#   sh scripts/create-env.sh pay.your-domain.com          behind your own proxy
#   sh scripts/create-env.sh pay.your-domain.com --https  with a certificate
set -eu
umask 077
cd "$(dirname "$0")/.."

domain="" https=""
for arg in "$@"; do
  case "$arg" in
    --https) https=1 ;;
    -*) echo "Unknown option: $arg" >&2; exit 2 ;;
    *) domain=$arg ;;
  esac
done
case "$domain" in
  *[!A-Za-z0-9.-]*) echo "Only the host name, without https:// and without a path: pay.your-domain.com" >&2; exit 2 ;;
esac
if [ -n "$https" ] && [ -z "$domain" ]; then
  echo "--https needs the host name: sh scripts/create-env.sh pay.your-domain.com --https" >&2
  exit 2
fi

# The key the compose file of version 1 fell back to. It is public.
old_default="bWFzdGVya2V5Zm9ybG9jYWxkZXZlbG9wbWVudG9ubHk="

value() { sed -n "s/^$1=//p" .env | tail -n 1 | tr -d "\"' \r"; }

# Replaces the line of a setting, commented out or not, or adds one.
put() {
  awk -v key="$1" -v line="$1=$2" '
    !done && ($0 ~ "^#? ?" key "=") { print line; done = 1; next }
    $0 ~ "^" key "=" { next }
    { print }
    END { if (!done) print line }' .env > .env.new
  mv .env.new .env
}

random() { head -c "$1" /dev/urandom | base64 | tr -d '\n' | tr '+/' '-_'; }

# Version 1 also started without a .env. Its database volume is named after the
# folder.
project=${COMPOSE_PROJECT_NAME:-$(basename "$PWD" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9_-')}
used_before=""
if docker volume inspect "${project}_ghost_glue_postgres_data" >/dev/null 2>&1; then used_before=1; fi

if [ -f .env ]; then
  cp .env .env.backup
  used_before=1
else
  cp .env.example .env
fi

case "$(value DJANGO_SECRET_KEY)" in
  ""|change-me*) put DJANGO_SECRET_KEY "$(random 48)"; echo "Added a key that signs sign-in tokens." ;;
esac

credential_key=$(value CREDENTIAL_ENCRYPTION_KEY)
if [ -z "$credential_key" ] || [ "$credential_key" = "$old_default" ]; then
  put CREDENTIAL_ENCRYPTION_KEY "$(random 32)"
  echo "Added a key that encrypts the stored keys of Ghost and your payment providers."
  if [ -n "$used_before" ] || [ -n "$credential_key" ]; then
    put CREDENTIAL_ENCRYPTION_KEY_PREVIOUS "$old_default"
    echo
    echo "This folder was used before without a key of its own."
    echo "What it stored stays readable. Move it to the new key after the start:"
    echo "  docker compose exec web python manage.py rotate_credential_key --apply"
    echo "Then empty CREDENTIAL_ENCRYPTION_KEY_PREVIOUS in .env and start again."
    echo "If you did have a key, put it into .env as CREDENTIAL_ENCRYPTION_KEY instead."
    echo
  fi
fi

if [ -n "$domain" ]; then
  put PAYGLUE_DOMAIN "$domain"
  put PUBLIC_APP_BASE_URL "https://$domain"
fi
if [ -n "$https" ]; then put COMPOSE_PROFILES https; fi

chmod 600 .env
echo "Your settings are in .env. Keep a copy somewhere safe: without"
echo "CREDENTIAL_ENCRYPTION_KEY a backup of the database is only half a backup."
echo "Next: docker compose up -d --build"
