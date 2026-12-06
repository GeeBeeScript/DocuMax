import * as Sentry from "@sentry/nextjs";
import { scrubEvent } from "@/lib/observability/scrub";

/**
 * Next.js instrumentation: error reporting to Sentry when SENTRY_DSN is set (otherwise nothing is initialised).
 * One init for both runtimes (Node and edge/middleware) - no PII (scrubEvent), no performance tracing; org id is
 * attached per request by requireActiveOrg(). The Sentry wizard's separate sentry.{server,edge}.config.ts are not
 * used: they initialised a second client with 100% tracing and without scrubbing.
 */
export async function register() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    tracesSampleRate: 0,
    // Sentry v11 collects user info and HTTP bodies by default; we send neither (scrubEvent also strips PII).
    dataCollection: { userInfo: false, httpBodies: [] },
    beforeSend: (event) => scrubEvent(event),
  });
}

export const onRequestError: typeof Sentry.captureRequestError = (...args) => {
  if (process.env.SENTRY_DSN) Sentry.captureRequestError(...args);
};
