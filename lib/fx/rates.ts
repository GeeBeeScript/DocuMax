import "server-only";
import { z } from "zod";
import { rateToMicros } from "@/lib/calc/fx";
import { DISPLAY_CURRENCIES, type FxRates } from "./currencies";

/**
 * Today's USD exchange rates for price estimates, from ExchangeRate-API's open endpoint (no key; daily updates;
 * attribution shown on the pricing page). Cached by Next for 6 hours. Any failure → null and the pages show USD
 * only — prices are charged in USD, so nothing depends on this.
 */
export const RATES_URL = "https://open.er-api.com/v6/latest/USD";
export const RATES_REVALIDATE_SECONDS = 6 * 60 * 60;

const Response = z.object({
  result: z.literal("success"),
  base_code: z.literal("USD"),
  time_last_update_unix: z.number().int().positive(),
  rates: z.record(z.string(), z.number()),
});

export function parseRates(json: unknown): FxRates | null {
  const parsed = Response.safeParse(json);
  if (!parsed.success) return null;
  const rates: FxRates["rates"] = {};
  for (const { code } of DISPLAY_CURRENCIES) {
    const micros = code === "USD" ? 1_000_000 : rateToMicros(parsed.data.rates[code] ?? Number.NaN);
    if (micros) rates[code] = micros;
  }
  return { updatedAt: new Date(parsed.data.time_last_update_unix * 1000).toISOString(), rates };
}

export async function getUsdRates(): Promise<FxRates | null> {
  try {
    const res = await fetch(RATES_URL, {
      next: { revalidate: RATES_REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return parseRates(await res.json());
  } catch {
    return null;
  }
}
