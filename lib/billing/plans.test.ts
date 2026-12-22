import { describe, expect, it } from "vitest";
import { PLANS, PLAN_IDS, chargePerCycle, yearlyDiscountPercent } from "./plans";

describe("plans", () => {
  it("defines every plan id", () => {
    expect(Object.keys(PLANS).sort()).toEqual([...PLAN_IDS].sort());
  });

  it("caps increase with plan tier", () => {
    expect(PLANS.free.documentsPerMonth!).toBeLessThan(PLANS.pro.documentsPerMonth!);
    expect(PLANS.pro.documentsPerMonth!).toBeLessThan(PLANS.business.documentsPerMonth!);
  });

  it("yearly is never more expensive than monthly", () => {
    for (const plan of Object.values(PLANS)) {
      if (plan.price) expect(plan.price.yearly).toBeLessThanOrEqual(plan.price.monthly);
    }
  });

  it("yearly is billed as 10 months (whole cents)", () => {
    for (const id of ["pro", "business"] as const) {
      const price = PLANS[id].price!;
      expect(price.yearly * 12).toBe(price.monthly * 10);
    }
  });

  it("computes the yearly discount", () => {
    expect(yearlyDiscountPercent()).toBe(17); // two months free
    expect(yearlyDiscountPercent(PLANS.business)).toBe(17);
  });
});

describe("chargePerCycle", () => {
  it("monthly charges the monthly price; yearly charges 12 × the monthly-equivalent, once", () => {
    expect(chargePerCycle(PLANS.pro, "monthly")).toBe(1500);
    expect(chargePerCycle(PLANS.pro, "yearly")).toBe(15000);
    expect(chargePerCycle(PLANS.business, "yearly")).toBe(45000);
    expect(chargePerCycle(PLANS.enterprise, "yearly")).toBeNull();
  });
});
