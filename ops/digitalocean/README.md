# DigitalOcean Droplet deployment

This deployment serves the static site through Nginx and runs the booking API as a local Node.js service. The API writes bookings to the existing Airtable table `tblaPATrlqb5HRtX2`; it does not write to the comments table. The Airtable token is entered on the Droplet and stored in `/etc/reabilitarebelicci.env`, never in this repository.

## Install on an Ubuntu 24.04 Droplet

After SSH or the Droplet web console is available, run as root:

```bash
curl -fsSL https://raw.githubusercontent.com/victorcrina-coder/tamara/main/ops/digitalocean/setup.sh -o /root/reabilitarebelicci-setup.sh
bash /root/reabilitarebelicci-setup.sh
```

The script downloads the public GitHub source, installs Nginx and Node.js, configures the website and API service, and prompts for the Airtable token without echoing it. It does not change DNS or accept the TLS certificate agreement for you.

## Finish DNS and HTTPS

1. Point the domain's apex `A` record to the Droplet's public IPv4 address. Point `www` to the apex or the same IPv4 address.
2. Ensure inbound TCP ports 80 and 443 are allowed in any DigitalOcean Cloud Firewall attached to the Droplet.
3. After DNS resolves to the Droplet, install and run Certbot as shown at the end of the setup script. Complete its interactive certificate prompts.
4. Verify `https://reabilitarebelicci.md/` and submit a real booking only after the Airtable field names and API token are confirmed.

The current execution workspace cannot open SSH connections to the Droplet, so this script is provided as a secure handoff path. The public GitHub Pages version continues using its existing API until DNS is moved.
