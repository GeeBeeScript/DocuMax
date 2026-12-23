import { shellCopy } from "@/content/app";
import { PLANS } from "@/lib/billing/plans";
import { dayDiff } from "@/lib/calc/period";
import type { BillingState } from "./queries";

export interface PlanChipModel {
  label: string;
  /** trial: in the free trial; free: on Free (worth upgrading); paid: a paid plan; attention: payment failed. */
  tone: "trial" | "free" | "paid" | "attention";
}

/** What the top bar's plan chip says, from the billing state. `today` is an ISO date (UTC). */
export function planChip(state: BillingState, today: string): PlanChipModel {
  const copy = shellCopy.planChip;
  const plan = PLANS[state.usage.plan];
  if (state.paymentFailed) return { label: copy.paymentFailed, tone: "attention" };
  if (state.usage.plan === "free") return { label: copy.free, tone: "free" };
  if (state.status === "trialing" && !state.hasCustomer && state.currentPeriodEnd) {
    const days = Math.max(dayDiff(today, state.currentPeriodEnd.slice(0, 10)), 0);
    return { label: copy.trial(plan.name, days), tone: "trial" };
  }
  return { label: plan.name, tone: "paid" };
}
