# syntax=docker/dockerfile:1
# DocuMax web app (Next.js standalone server). Built by .github/workflows/deploy.yml; runs behind Caddy
# (deploy/compose.yml). There is no public/ folder: static assets live in app/. NEXT_PUBLIC_* values are inlined
# into the browser bundle at build time, so they are build args.
# The build must not run in /app: this project has an app/ folder with an app/app/ route group, and with the project
# itself at /app the root layout (/app/app/layout.tsx) was confused with the signed-in area's layout, so every page
# redirected to /login. Any other directory works.
FROM node:22-slim AS deps
WORKDIR /srv/documax
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-slim AS build
WORKDIR /srv/documax
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /srv/documax/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_PADDLE_CLIENT_TOKEN
ARG NEXT_PUBLIC_SENTRY_DSN
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_PADDLE_CLIENT_TOKEN=$NEXT_PUBLIC_PADDLE_CLIENT_TOKEN \
    NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN
# Optional Sentry source-map upload: the token is a BuildKit secret, never stored in an image layer.
RUN --mount=type=secret,id=sentry_auth_token,env=SENTRY_AUTH_TOKEN npm run build

FROM node:22-slim AS runner
WORKDIR /srv/documax
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /srv/documax/.next/standalone ./
COPY --from=build --chown=node:node /srv/documax/.next/static ./.next/static
# Static files served from the site root (logo artwork, email icon); the standalone output doesn't include them.
COPY --from=build --chown=node:node /srv/documax/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
