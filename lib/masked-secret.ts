/**
 * Detects secrets that were copied in their *masked* display form - e.g. a key shown as `eyJhbGciOiJI••••••` by a
 * CLI table or dashboard. Such a value is not the secret: sent as an HTTP header it crashes fetch ("Cannot convert
 * argument to a ByteString") and authentication fails. Real keys (JWTs, `sb_…`, API keys) are plain ASCII.
 */
const MASK_CHARS = /[•●…]|\*{3,}/; // • ● … or ***

export function looksMasked(value: string | undefined): boolean {
  return value !== undefined && MASK_CHARS.test(value);
}

export const MASKED_SECRET_HINT =
  "looks masked (contains •/*** placeholder characters, not the real key). Regenerate .env.local with " +
  "`npm run env:local` in your own terminal while local Supabase is running.";
