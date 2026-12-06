import { PLANS, type BillingInterval } from "../lib/billing/plans";
import { PAID_PLANS, type PaidPlan } from "../lib/billing/paddle";

/**
 * The Paddle catalog DocuMax expects (`npm run paddle:setup`). Pure - derived from lib/billing/plans.ts so Paddle
 * prices can't drift from what the pricing page shows. Unit-tested.
 */

/** Marks the product as ours, so re-runs find it instead of creating a second one. */
export const PRODUCT_MARKER = { app: "documax" } as const;

export interface DesiredPrice {
  plan: PaidPlan;
  interval: BillingInterval;
  /** .env.local key that holds this price's id. */
  envKey: string;
  /** Charged per billing cycle, in cents, as Paddle wants it (string). */
  amount: string;
  billingCycle: { interval: "month" | "year"; frequency: 1 };
  description: string;
}

export function desiredPrices(): DesiredPrice[] {
  return PAID_PLANS.flatMap((plan) => {
    const p = PLANS[plan];
    if (!p.price) throw new Error(`Plan ${plan} has no list price`);
    return (["monthly", "yearly"] as const).map((interval) => {
      // plans.ts holds monthly-equivalent prices; yearly is billed once for 12 months.
      const perCycle = interval === "monthly" ? p.price!.monthly : p.price!.yearly * 12;
      return {
        plan,
        interval,
        envKey: `PADDLE_PRICE_${plan.toUpperCase()}_${interval.toUpperCase()}`,
        amount: String(perCycle),
        billingCycle: { interval: interval === "monthly" ? "month" : "year", frequency: 1 },
        description: `DocuMax ${p.name} - ${interval}`,
      } satisfies DesiredPrice;
    });
  });
}

/**
 * One plan per organization: exactly one unit. Paddle's default (1–100) shows a quantity picker in checkout, which
 * would let a customer pay several times for the same org plan.
 */
export const SINGLE_QUANTITY = { minimum: 1, maximum: 1 } as const;

export interface ExistingPrice {
  id: string;
  status: string;
  unit_price: { amount: string; currency_code: string };
  billing_cycle: { interval: string; frequency: number } | null;
  custom_data?: Record<string, unknown> | null;
  quantity?: { minimum: number; maximum: number } | null;
}

/** True when the price still allows buying more than one unit (needs a PATCH to SINGLE_QUANTITY). */
export const allowsMultipleUnits = (price: ExistingPrice) =>
  price.quantity?.minimum !== SINGLE_QUANTITY.minimum || price.quantity?.maximum !== SINGLE_QUANTITY.maximum;

/** An active USD price that already matches `want` exactly (plan, interval, amount, cycle), if any. */
export function findMatchingPrice(existing: readonly ExistingPrice[], want: DesiredPrice) {
  return existing.find(
    (p) =>
      p.status === "active" &&
      p.custom_data?.plan === want.plan &&
      p.custom_data?.interval === want.interval &&
      p.unit_price.currency_code === "USD" &&
      p.unit_price.amount === want.amount &&
      p.billing_cycle?.interval === want.billingCycle.interval &&
      p.billing_cycle.frequency === 1,
  );
}
