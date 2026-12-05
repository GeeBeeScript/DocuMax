#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04 server for DocuMax (docs/RUNBOOKS.md → First-time server setup).
# Run as root:  bash server-setup.sh "<public key of the GitHub deploy key>"
# Installs Docker, a firewall (SSH + HTTP/S only), a 2 GB swap file, and a `deploy` user that can run Docker.
set -euo pipefail

DEPLOY_PUBLIC_KEY="${1:?usage: server-setup.sh \"ssh-ed25519 AAAA... github-deploy\"}"

apt-get update
apt-get install -y ca-certificates curl ufw unattended-upgrades

# Docker Engine + Compose plugin (official convenience script).
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi

# Firewall: SSH, HTTP, HTTPS (and HTTP/3). Docker-published ports are only 80/443 (deploy/compose.yml).
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

# Swap: headroom for Chromium + OCR on small servers.
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

# Deploy user: key-only SSH login, member of the docker group, owns /opt/documax.
if ! id deploy >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" deploy
fi
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
grep -qxF "$DEPLOY_PUBLIC_KEY" /home/deploy/.ssh/authorized_keys 2>/dev/null ||
  echo "$DEPLOY_PUBLIC_KEY" >> /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys
install -d -m 750 -o deploy -g deploy /opt/documax

# Security updates install automatically.
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "Done. Next: create /opt/documax/app.env from deploy/app.env.example (owner: deploy, mode 600)."
