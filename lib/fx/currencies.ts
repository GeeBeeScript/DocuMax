/**
 * Currencies the pricing pages can show estimates in. Prices are set and charged in USD (BASE_CURRENCY); every
 * entry here uses two-decimal minor units, which `lib/calc/fx` assumes.
 */
export const DISPLAY_CURRENCIES = [
  { code: "USD", label: "US dollar" },
  { code: "EUR", label: "Euro" },
  { code: "GBP", label: "British pound" },
  { code: "CAD", label: "Canadian dollar" },
  { code: "AUD", label: "Australian dollar" },
  { code: "NGN", label: "Nigerian naira" },
  { code: "GHS", label: "Ghanaian cedi" },
  { code: "KES", label: "Kenyan shilling" },
  { code: "ZAR", label: "South African rand" },
  { code: "INR", label: "Indian rupee" },
  { code: "AED", label: "UAE dirham" },
] as const;

export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number]["code"];

export const isDisplayCurrency = (code: string): code is DisplayCurrency =>
  DISPLAY_CURRENCIES.some((c) => c.code === code);

/** USD → currency rates in micros (lib/calc/fx), plus when the provider last updated them. Serializable. */
export interface FxRates {
  updatedAt: string;
  rates: Partial<Record<DisplayCurrency, number>>;
}
