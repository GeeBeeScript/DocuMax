import { z } from "zod";
import { looksMasked, MASKED_SECRET_HINT } from "./masked-secret";

/**
 * Environment validation. Import `serverEnv()` only from server code / the worker,
 * `clientEnv` anywhere. Values are parsed lazily so `next build` and unit tests
 * don't require a fully populated environment.
 */

/** A Supabase key: present and not a masked placeholder copied from a status table. */
const supabaseKey = z
  .string()
  .min(1)
  .refine((v) => !looksMasked(v), MASKED_SECRET_HINT);

const clientSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseKey,
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
});

const serverSchema = clientSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: supabaseKey,
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  /** `mock` = deterministic dev/test model (lib/ai/dev-model.ts); extractionModel() refuses it in production. */
  AI_PROVIDER: z.enum(["anthropic", "openai", "openrouter", "mock"]).default("openrouter"),
  /** Optional: each provider has a default model (lib/ai/provider.ts → DEFAULT_MODELS). */
  AI_MODEL: z.string().min(1).optional(),
  /** OpenRouter: only route to zero-data-retention endpoints (default on; off only for evals on free models). */
  OPENROUTER_ZDR: z.stringbool().default(true),
  /** Optional reasoning effort for providers that support it (Anthropic: low … max). Unset = model default. */
  AI_EFFORT: z.enum(["low", "medium", "high", "xhigh", "max"]).optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  /** Paddle Billing (ADR-025). Without an API key, billing actions say "billing isn't set up". */
  PADDLE_ENVIRONMENT: z.enum(["sandbox", "production"]).default("sandbox"),
  PADDLE_API_KEY: z.string().optional(),
  /** Secret of the notification destination (Paddle → Developer tools → Notifications). */
  PADDLE_WEBHOOK_SECRET: z.string().optional(),
  /**
   * Accept webhooks only from Paddle's published IPs (lib/billing/paddle-ips.ts). `auto` = on in production builds,
   * off in development and tests (local tunnels change the source address). `off` is an escape hatch.
   */
  PADDLE_WEBHOOK_IP_CHECK: z.enum(["auto", "on", "off"]).default("auto"),
  /** Paddle price ids (pri_…) per plan and interval (lib/billing/paddle.ts). Unset = that plan can't be bought yet. */
  PADDLE_PRICE_PRO_MONTHLY: z.string().optional(),
  PADDLE_PRICE_PRO_YEARLY: z.string().optional(),
  PADDLE_PRICE_BUSINESS_MONTHLY: z.string().optional(),
  PADDLE_PRICE_BUSINESS_YEARLY: z.string().optional(),
  /** Client-side token for Paddle.js on the checkout page (safe to expose). */
  NEXT_PUBLIC_PADDLE_CLIENT_TOKEN: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
});

export type ClientEnv = z.infer<typeof clientSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function format(error: z.ZodError) {
  return error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
}

/**
 * `KEY=` (empty) in an env file means "not set". Dropping empty values lets defaults and `.optional()` apply  -
 * otherwise `AI_MODEL=` fails `min(1)` and `AI_EFFORT=` fails the enum, as in a fresh `.env.local` from
 * `npm run env:local`, which keeps the template's empty optional keys.
 */
export function withoutEmptyValues(env: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) if (value !== undefined && value !== "") out[key] = value;
  return out;
}

let cachedServer: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("serverEnv() must not be called in the browser");
  }
  if (!cachedServer) {
    const parsed = serverSchema.safeParse(withoutEmptyValues(process.env));
    if (!parsed.success) {
      throw new Error(`Invalid server environment:\n${format(parsed.error)}`);
    }
    cachedServer = parsed.data;
  }
  return cachedServer;
}

let cachedClient: ClientEnv | undefined;

export function clientEnv(): ClientEnv {
  if (!cachedClient) {
    // NEXT_PUBLIC_* must be referenced literally so Next inlines them.
    const parsed = clientSchema.safeParse(
      withoutEmptyValues({
        NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      }),
    );
    if (!parsed.success) {
      throw new Error(`Invalid client environment:\n${format(parsed.error)}`);
    }
    cachedClient = parsed.data;
  }
  return cachedClient;
}
