#!/usr/bin/env bash
# Runs on the server, called by .github/workflows/deploy.yml over SSH. Reads a GHCR token on stdin.
# Env: IMAGE_PREFIX, DOCUMAX_TAG, APP_DOMAIN, GH_ACTOR.
set -euo pipefail
: "${IMAGE_PREFIX:?}" "${DOCUMAX_TAG:?}" "${APP_DOMAIN:?}" "${GH_ACTOR:?}"
read -r token

cd /opt/documax
test -f app.env || { echo "Missing /opt/documax/app.env — copy deploy/app.env.example and fill it in." >&2; exit 1; }

# Values compose interpolates (image names/tag, domain). Secrets stay in app.env.
printf 'IMAGE_PREFIX=%s\nDOCUMAX_TAG=%s\nAPP_DOMAIN=%s\n' "$IMAGE_PREFIX" "$DOCUMAX_TAG" "$APP_DOMAIN" > .env

printf '%s\n' "$token" | docker login ghcr.io -u "$GH_ACTOR" --password-stdin
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
docker compose pull
docker compose up -d --remove-orphans
# A changed Caddyfile doesn't recreate the caddy container; reload it so new sites/redirects apply (no downtime).
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
docker image prune -f
echo "Deployed $DOCUMAX_TAG"
