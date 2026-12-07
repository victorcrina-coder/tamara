#!/usr/bin/env bash
set -euo pipefail

REPO="https://codeload.github.com/victorcrina-coder/tamara/tar.gz/refs/heads/main"
WEB_ROOT="/var/www/reabilitarebelicci"
APP_ROOT="/opt/reabilitarebelicci"
ENV_FILE="/etc/reabilitarebelicci.env"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this script as root, for example: sudo bash setup.sh" >&2
  exit 1
fi

if [[ -r /etc/os-release ]]; then . /etc/os-release; fi
if [[ "${ID:-}" != "ubuntu" ]]; then
  echo "This setup script is written for the Ubuntu Droplet image." >&2
  exit 1
fi

echo "Installing Nginx, Node.js, and download tools..."
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y nginx nodejs curl ca-certificates tar python3
node --version

echo "Downloading the public site source from GitHub..."
curl --fail --silent --show-error --location "$REPO" -o "$WORK/site.tar.gz"
mkdir "$WORK/site"
tar -xzf "$WORK/site.tar.gz" -C "$WORK/site" --strip-components=1

install -d -m 755 "$WEB_ROOT" "$APP_ROOT"
find "$WEB_ROOT" -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
cp -a "$WORK/site"/. "$WEB_ROOT"/
install -m 644 "$WEB_ROOT/ops/digitalocean/server.mjs" "$APP_ROOT/server.mjs"
chown -R www-data:www-data "$WEB_ROOT" "$APP_ROOT"

# The public GitHub Pages copy continues using its current API. On this
# DigitalOcean copy, route submissions locally through Nginx to the Node API.
python3 - "$WEB_ROOT/app.js" <<'PY'
from pathlib import Path
import sys
p = Path(sys.argv[1])
s = p.read_text()
old = "fetch('https://health-kinesiology-ro.victorbar.chatgpt.site/api/bookings'"
new = "fetch('/api/bookings'"
if old in s:
    p.write_text(s.replace(old, new))
elif new not in s:
    raise SystemExit("Could not locate the booking API URL in app.js; deployment stopped.")
PY

if [[ ! -s "$ENV_FILE" ]]; then
  echo "The Airtable token will be saved only in $ENV_FILE (mode 600), not in GitHub."
  read -r -s -p "Paste the Airtable personal access token: " AIRTABLE_TOKEN
  echo
  if [[ ! "$AIRTABLE_TOKEN" =~ ^[A-Za-z0-9._-]+$ ]]; then
    echo "The token contains unexpected characters; no token was saved." >&2
    exit 1
  fi
  umask 077
  printf 'AIRTABLE_TOKEN=%s\n' "$AIRTABLE_TOKEN" > "$ENV_FILE"
  unset AIRTABLE_TOKEN
fi
chmod 600 "$ENV_FILE"
chown root:root "$ENV_FILE"

install -m 644 "$WEB_ROOT/ops/digitalocean/nginx.conf" /etc/nginx/sites-available/reabilitarebelicci
ln -sfn /etc/nginx/sites-available/reabilitarebelicci /etc/nginx/sites-enabled/reabilitarebelicci
rm -f /etc/nginx/sites-enabled/default
install -m 644 "$WEB_ROOT/ops/digitalocean/reabilitarebelicci-api.service" /etc/systemd/system/reabilitarebelicci-api.service

nginx -t
systemctl daemon-reload
systemctl enable --now reabilitarebelicci-api
systemctl enable --now nginx
curl --fail --silent http://127.0.0.1/healthz
echo
echo "Deployment files are installed. Next: point the domain A records to this Droplet, then run:"
echo "  apt-get install -y certbot python3-certbot-nginx"
echo "  certbot --nginx -d reabilitarebelicci.md -d www.reabilitarebelicci.md"
echo "If a DigitalOcean Cloud Firewall is attached, allow inbound TCP 80 and 443."
