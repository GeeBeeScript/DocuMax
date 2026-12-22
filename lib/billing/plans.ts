/**
 * Plan catalogue - single source of truth for document caps, seats and list prices (pricing page, billing page,
 * quota enforcement mirror in `plan_limits`). Prices are per organization, in US cents, as a monthly equivalent:
 * yearly = 10 × monthly billed once a year (two months free). The Paddle prices (dashboard) must match them.
 */
import { cents, multiplyCents, type Cents } from "@/lib/calc/money";

export const PLAN_IDS = ["free", "pro", "business", "enterprise"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export type BillingInterval = "monthly" | "yearly";

/** Prices are set and charged in this currency; the pricing page can show estimates in others (lib/fx). */
export const BASE_CURRENCY = "USD";

/** New organizations (a user's first) get this plan free for one month - `start_trial()` in the database. */
export const TRIAL = { plan: "pro", months: 1 } as const;

export interface Plan {
  id: PlanId;
  name: string;
  /** Documents processed per calendar month. `null` = custom/unlimited (enterprise). */
  documentsPerMonth: number | null;
  /** Included seats. `null` = custom. */
  seats: number | null;
  /** Monthly-equivalent price per interval. `null` = contact sales. */
  price: Record<BillingInterval, Cents> | null;
}

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    documentsPerMonth: 25,
    seats: 1,
    price: { monthly: cents(0), yearly: cents(0) },
  },
  pro: {
    id: "pro",
    name: "Pro",
    documentsPerMonth: 500,
    seats: 5,
    price: { monthly: cents(1500), yearly: cents(1250) },
  },
  business: {
    id: "business",
    name: "Business",
    documentsPerMonth: 2500,
    seats: 20,
    price: { monthly: cents(4500), yearly: cents(3750) },
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    documentsPerMonth: null,
    seats: null,
    price: null,
  },
};

/** Yearly discount as a whole percentage, derived from the Pro plan prices. */
export function yearlyDiscountPercent(plan: Plan = PLANS.pro): number {
  if (!plan.price || plan.price.monthly === 0) return 0;
  return Math.round((1 - plan.price.yearly / plan.price.monthly) * 100);
}

/**
 * What one billing cycle actually charges: the monthly price, or 12 × the monthly-equivalent yearly price (billed
 * once). The Paddle prices (scripts/paddle-catalog.ts) and the pricing page's "billed yearly" line both use this.
 */
export function chargePerCycle(plan: Plan, interval: BillingInterval): Cents | null {
  if (!plan.price) return null;
  return interval === "monthly" ? plan.price.monthly : multiplyCents(plan.price.yearly, "12");
}
