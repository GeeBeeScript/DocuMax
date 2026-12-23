import { describe, expect, it } from "vitest";
import { planChip } from "./plan-chip";
import type { BillingState } from "./queries";

const state = (over: Partial<BillingState> & { plan?: BillingState["usage"]["plan"] }): BillingState => ({
  usage: {
    plan: over.plan ?? "pro",
    documentsUsed: 0,
    documentsCap: 500,
    seatsUsed: 1,
    seatsCap: 5,
    periodStart: "2026-12-01",
  },
  status: "active",
  interval: "monthly",
  currentPeriodEnd: "2027-01-22T22:23:20Z",
  cancelAtPeriodEnd: false,
  paymentFailed: false,
  hasCustomer: true,
  ...over,
});

describe("planChip", () => {
  it("trial: days left until the trial ends, singular and 'today'", () => {
    const trial = { status: "trialing", hasCustomer: false } as const;
    expect(planChip(state({ ...trial, currentPeriodEnd: "2027-01-04T10:00:00Z" }), "2026-12-23")).toEqual({
      label: "Pro trial · 12 days left",
      tone: "trial",
    });
    expect(planChip(state({ ...trial, currentPeriodEnd: "2026-12-24T10:00:00Z" }), "2026-12-23").label).toBe(
      "Pro trial · 1 day left",
    );
    expect(planChip(state({ ...trial, currentPeriodEnd: "2026-12-23T23:00:00Z" }), "2026-12-23").label).toBe(
      "Pro trial ends today",
    );
  });

  it("free nudges an upgrade, paid shows the plan, a failed payment wins over everything", () => {
    expect(planChip(state({ plan: "free", status: "none", hasCustomer: false }), "2026-12-23")).toEqual({
      label: "Free plan · Upgrade",
      tone: "free",
    });
    expect(planChip(state({ plan: "business" }), "2026-12-23")).toEqual({ label: "Business", tone: "paid" });
    expect(planChip(state({ paymentFailed: true, status: "past_due" }), "2026-12-23").tone).toBe("attention");
  });
});
