/**
 * Builds `.env.local` for local development (`npm run env:local`). Pure: no files, no processes — unit-tested.
 *
 * Inputs: the `.env.example` template, the output of `npx supabase status -o env`, and the current `.env.local`
 * (if any). Local Supabase values are always refreshed; every other value you already set (API keys, Paddle ids…)
 * is kept; anything still unset gets the template's default. Secrets never leave the machine.
 */

import { looksMasked } from "../lib/masked-secret";

export type EnvMap = Record<string, string>;

const LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/;
const AI_KEYS = ["OPENROUTER_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_API_KEY"] as const;

/** Values the app needs that are outside our control: shown as "still to fill in" when empty. */
export const EXTERNAL_KEYS = [
  ...AI_KEYS,
  "PADDLE_API_KEY",
  "PADDLE_WEBHOOK_SECRET",
  "PADDLE_PRICE_PRO_MONTHLY",
  "PADDLE_PRICE_PRO_YEARLY",
  "PADDLE_PRICE_BUSINESS_MONTHLY",
  "PADDLE_PRICE_BUSINESS_YEARLY",
  "NEXT_PUBLIC_PADDLE_CLIENT_TOKEN",
] as const;

/** Value of one `KEY=value` line: quotes removed, or a trailing ` # comment` dropped when unquoted. */
function value(raw: string) {
  const v = raw.trim();
  const quoted = /^(["'])(.*)\1$/.exec(v);
  if (quoted) return quoted[2]!;
  return v.replace(/(^|\s+)#.*$/, "").trim();
}

export function parseEnv(text: string): EnvMap {
  const out: EnvMap = {};
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*#/.test(line)) continue;
    const m = LINE.exec(line);
    if (m) out[m[1]!] = value(m[2]!);
  }
  return out;
}

/** `supabase status -o env` → the values our app reads. Throws if the stack isn't running. */
export function supabaseValues(status: EnvMap): EnvMap {
  const required = {
    API_URL: status.API_URL,
    ANON_KEY: status.ANON_KEY,
    SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
  };
  const missing = Object.entries(required)
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) throw new Error(`Local Supabase isn't running (missing ${missing.join(", ")}).`);
  // The Supabase CLI can print keys masked (e.g. when it detects it is being run by an automated agent).
  // Writing those would leave an .env.local that can't authenticate — refuse instead (names only, no values).
  const masked = Object.entries(required)
    .filter(([, v]) => looksMasked(v))
    .map(([k]) => k);
  if (masked.length) {
    throw new Error(
      `Supabase printed masked values for ${masked.join(", ")}. Run \`npm run env:local\` yourself in a normal ` +
        "terminal (not through an automated agent) so the real local keys are written.",
    );
  }
  return {
    NEXT_PUBLIC_SUPABASE_URL: status.API_URL!,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY!,
    SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY!,
    ...(status.DB_URL ? { SUPABASE_DB_URL: status.DB_URL } : {}),
  };
}

const quote = (v: string) => (/[\s#"'=]/.test(v) ? JSON.stringify(v) : v);

/**
 * Set specific keys in an existing env file: replaces the value on an existing `KEY=` line (keeping its trailing
 * comment and the rest of the file untouched) or appends missing keys at the end. Line endings are preserved.
 */
export function setEnvValues(text: string, updates: EnvMap): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const pending = new Map(Object.entries(updates));
  const lines = text.split(/\r?\n/).map((line) => {
    if (/^\s*#/.test(line)) return line;
    const m = LINE.exec(line);
    if (!m || !pending.has(m[1]!)) return line;
    const v = pending.get(m[1]!)!;
    pending.delete(m[1]!);
    const comment = /^\s*(["']).*\1/.test(m[2]!) ? "" : (/(?:^|\s+)(#.*)$/.exec(m[2]!)?.[1] ?? "");
    return `${m[1]}=${quote(v)}${comment ? `  ${comment}` : ""}`;
  });
  while (lines.length && lines.at(-1) === "") lines.pop();
  for (const [k, v] of pending) lines.push(`${k}=${quote(v)}`);
  return lines.join(eol) + eol;
}

/**
 * The new file: the template's layout and comments, with values filled in. Keys in the current file that the
 * template doesn't know are kept at the end.
 */
export function buildEnvFile(template: string, supabase: EnvMap, current: EnvMap) {
  const defaults = parseEnv(template);
  const hasAiKey = AI_KEYS.some((k) => current[k]);
  const fixed: EnvMap = {
    ...supabase,
    // Without an AI key, extraction uses the deterministic mock model so uploads still work end to end.
    ...(!current.AI_PROVIDER && !hasAiKey ? { AI_PROVIDER: "mock" } : {}),
  };
  const resolve = (key: string) => fixed[key] ?? (current[key] || defaults[key] || "");

  const lines = template.split(/\r?\n/).map((line) => {
    if (/^\s*#/.test(line)) return line;
    const m = LINE.exec(line);
    if (!m) return line;
    const comment = /^\s*(["']).*\1/.test(m[2]!) ? "" : (/(?:^|\s+)(#.*)$/.exec(m[2]!)?.[1] ?? "");
    const v = resolve(m[1]!);
    return `${m[1]}=${quote(v)}${comment ? `  ${comment}` : ""}`;
  });
  const extra = Object.keys(current).filter((k) => !(k in defaults));
  while (lines.at(-1) === "") lines.pop();
  if (extra.length) {
    lines.push("", "# --- Your other values ---", ...extra.map((k) => `${k}=${quote(current[k]!)}`));
  }
  const text = lines.join("\n").replace(/\n*$/, "\n");
  const missing = EXTERNAL_KEYS.filter((k) => !resolve(k));
  return { text, missing };
}
