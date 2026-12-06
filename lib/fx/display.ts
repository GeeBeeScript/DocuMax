import { convertCents, roundToWholeUnits } from "@/lib/calc/fx";
import type { Cents } from "@/lib/calc/money";
import { BASE_CURRENCY } from "@/lib/billing/plans";
import type { DisplayCurrency, FxRates } from "./currencies";

/** "€14", "₦68,959", "$12.50" - local symbols, no trailing ".00". */
function format(amount: Cents, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol" })
    .format(amount / 100)
    .replace(/\.00$/, "");
}

/**
 * A USD price for display in `currency`: exact in USD, otherwise an estimate at today's rate rounded to whole
 * units ("≈ €14"). Falls back to USD when there's no rate. Pure - client-safe.
 */
export function displayPrice(
  amount: Cents,
  currency: DisplayCurrency,
  rates: FxRates | null,
): { text: string; currency: DisplayCurrency; approximate: boolean } {
  const rate = rates?.rates[currency];
  if (currency === BASE_CURRENCY || !rate || amount === 0) {
    const shown = currency !== BASE_CURRENCY && rate && amount === 0 ? currency : BASE_CURRENCY;
    return { text: format(amount, shown), currency: shown, approximate: false };
  }
  const converted = roundToWholeUnits(convertCents(amount, rate));
  return {
    text: `≈ ${format(converted, currency)}`,
    currency,
    approximate: true,
  };
}
