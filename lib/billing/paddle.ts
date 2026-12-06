import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import type { BillingInterval, PlanId } from "./plans";

/**
 * Paddle Billing access (server only, ADR-025). Plain `fetch` + zod instead of an SDK: we use four endpoints.
 * Without an API key, billing actions say "billing isn't set up" instead of failing. Webhook signatures are
 * verified locally (HMAC), with no API call.
 */

export class BillingNotConfigured extends Error {
  constructor() {
    super("Billing isn't set up yet.");
    this.name = "BillingNotConfigured";
  }
}

export class PaddleApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
  ) {
    super(`Paddle API error ${status}${code ? ` (${code})` : ""}`);
    this.name = "PaddleApiError";
  }
}

export type PaidPlan = Extract<PlanId, "pro" | "business">;
export const PAID_PLANS: readonly PaidPlan[] = ["pro", "business"];

/** True when an API key is set (billing actions explain instead of failing otherwise). */
export const billingConfigured = () => !!serverEnv().PADDLE_API_KEY;

const API_BASE = { sandbox: "https://sandbox-api.paddle.com", production: "https://api.paddle.com" } as const;

const ErrorBody = z.object({ error: z.object({ code: z.string().optional() }).optional() });

/** One Paddle API call; the response's `data` is validated with `schema`. */
export async function paddleApi<T extends z.ZodType>(
  path: string,
  schema: T,
  { method = "GET", body }: { method?: "GET" | "POST" | "PATCH"; body?: unknown } = {},
): Promise<z.infer<T>> {
  const env = serverEnv();
  if (!env.PADDLE_API_KEY) throw new BillingNotConfigured();
  const res = await fetch(`${API_BASE[env.PADDLE_ENVIRONMENT]}${path}`, {
    method,
    headers: { Authorization: `Bearer ${env.PADDLE_API_KEY}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const json: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new PaddleApiError(res.status, ErrorBody.safeParse(json).data?.error?.code);
  const parsed = z.object({ data: schema }).parse(json) as { data: z.infer<T> };
  return parsed.data;
}

function priceTable(): Record<PaidPlan, Record<BillingInterval, string | undefined>> {
  const env = serverEnv();
  return {
    pro: { monthly: env.PADDLE_PRICE_PRO_MONTHLY, yearly: env.PADDLE_PRICE_PRO_YEARLY },
    business: { monthly: env.PADDLE_PRICE_BUSINESS_MONTHLY, yearly: env.PADDLE_PRICE_BUSINESS_YEARLY },
  };
}

export const priceIdFor = (plan: PaidPlan, interval: BillingInterval) => priceTable()[plan][interval] ?? null;

/**
 * Which plan a Paddle price stands for: our env mapping first, then the price's `custom_data.plan` (set it on the
 * prices in the dashboard so both agree - docs/DATA_MODEL.md).
 */
export function planForPrice(price: {
  id: string;
  custom_data?: Record<string, unknown> | null;
}): PaidPlan | null {
  for (const plan of PAID_PLANS) {
    const prices = priceTable()[plan];
    if (prices.monthly === price.id || prices.yearly === price.id) return plan;
  }
  const meta = price.custom_data?.plan;
  return typeof meta === "string" && (PAID_PLANS as readonly string[]).includes(meta)
    ? (meta as PaidPlan)
    : null;
}

/**
 * Verifies a `Paddle-Signature` header (`ts=<unix seconds>;h1=<hex HMAC-SHA256 of "<ts>:<raw body>">`).
 * Rejects signatures older than `toleranceSeconds` (replays). Pure - unit-tested.
 */
export function verifyPaddleSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  { now = Date.now(), toleranceSeconds = 300 }: { now?: number; toleranceSeconds?: number } = {},
): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(";").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const ts = Number(parts.ts);
  if (!Number.isInteger(ts) || Math.abs(now / 1000 - ts) > toleranceSeconds) return false;
  const signatures = header
    .split(";")
    .filter((p) => p.trim().startsWith("h1="))
    .map((p) => p.trim().slice(3));
  const expected = createHmac("sha256", secret).update(`${parts.ts}:${rawBody}`).digest();
  return signatures.some((sig) => {
    const given = Buffer.from(sig, "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** Signs a body the way Paddle does - tests and local tooling only. */
export function signPaddleBody(rawBody: string, secret: string, ts = Math.floor(Date.now() / 1000)): string {
  return `ts=${ts};h1=${createHmac("sha256", secret).update(`${ts}:${rawBody}`).digest("hex")}`;
}
