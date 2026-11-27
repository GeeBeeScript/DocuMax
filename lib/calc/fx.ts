import { cents, type Cents } from "./money";

/**
 * Currency conversion for price estimates. Rates are integers in millionths ("micros": 0.92 → 920000) so the
 * conversion is exact integer math (BigInt), rounded half away from zero — no floating-point money.
 */

const MICROS = BigInt(1_000_000);
const ZERO = BigInt(0);
const TWO = BigInt(2);

/** A provider's decimal rate as micros (null for missing, zero, negative or non-finite rates). */
export function rateToMicros(rate: number): number | null {
  if (!Number.isFinite(rate) || rate <= 0) return null;
  const micros = Math.round(rate * 1_000_000);
  return micros > 0 ? micros : null;
}

/** `amount` (minor units of the base currency) × rate → minor units of the target currency. */
export function convertCents(amount: Cents, rateMicros: number): Cents {
  const product = BigInt(amount) * BigInt(rateMicros);
  const negative = product < ZERO;
  const abs = negative ? -product : product;
  const rounded = (abs + MICROS / TWO) / MICROS;
  return cents(Number(negative ? -rounded : rounded));
}

/** Rounds to whole currency units (estimates are shown without cents), half away from zero. */
export function roundToWholeUnits(amount: Cents): Cents {
  const sign = amount < 0 ? -1 : 1;
  const abs = Math.abs(amount);
  return cents(sign * (Math.floor((abs + 50) / 100) * 100));
}
