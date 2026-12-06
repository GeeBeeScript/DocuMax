/**
 * "Try the demo" settings (ADR-028). The database enforces the per-organization limits
 * (supabase/migrations/20261205090000_demo.sql); these constants mirror them for copy and checks.
 */

/** How long a demo organization lives before the worker deletes it. */
export const DEMO_TTL_HOURS = 24;

/** Demo organizations allowed to exist at once (protects the database and storage quotas). */
export const DEMO_MAX_ACTIVE = 100;

/** Mirrors limit_demo_documents(): documents per demo organization, and the per-file size limit. */
export const DEMO_MAX_DOCUMENTS = 12;
export const DEMO_MAX_FILE_MB = 10;

/**
 * Demo users get addresses on a reserved test domain (RFC 2606) - no mail is ever sent to them, and the cleanup
 * only deletes users whose address ends with it.
 */
export const DEMO_EMAIL_DOMAIN = "demo.documax.test";

export const demoEmail = (id: string) => `visitor-${id}@${DEMO_EMAIL_DOMAIN}`;

export function isDemoEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`);
}

export function demoExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + DEMO_TTL_HOURS * 3600_000);
}
