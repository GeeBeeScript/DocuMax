// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PLANS } from "../lib/billing/plans";
import {
  SINGLE_QUANTITY,
  allowsMultipleUnits,
  desiredPrices,
  findMatchingPrice,
  type ExistingPrice,
} from "./paddle-catalog";
import { setEnvValues } from "./env-file";

describe("desiredPrices", () => {
  it("derives the four Paddle prices from lib/billing/plans.ts", () => {
    expect(
      desiredPrices().map((p) => [p.envKey, p.amount, p.billingCycle.interval, p.plan, p.interval]),
    ).toEqual([
      ["PADDLE_PRICE_PRO_MONTHLY", String(PLANS.pro.price!.monthly), "month", "pro", "monthly"],
      ["PADDLE_PRICE_PRO_YEARLY", String(PLANS.pro.price!.yearly * 12), "year", "pro", "yearly"],
      [
        "PADDLE_PRICE_BUSINESS_MONTHLY",
        String(PLANS.business.price!.monthly),
        "month",
        "business",
        "monthly",
      ],
      [
        "PADDLE_PRICE_BUSINESS_YEARLY",
        String(PLANS.business.price!.yearly * 12),
        "year",
        "business",
        "yearly",
      ],
    ]);
  });

  it("matches the advertised prices: Pro $15/mo or $150/yr, Business $45/mo or $450/yr", () => {
    expect(desiredPrices().map((p) => p.amount)).toEqual(["1500", "15000", "4500", "45000"]);
  });
});

describe("findMatchingPrice", () => {
  const want = desiredPrices()[0]!; // Pro monthly, 1500
  const base: ExistingPrice = {
    id: "pri_ok",
    status: "active",
    unit_price: { amount: "1500", currency_code: "USD" },
    billing_cycle: { interval: "month", frequency: 1 },
    custom_data: { plan: "pro", interval: "monthly" },
  };

  it("reuses an identical active price (re-runs don't duplicate)", () => {
    expect(findMatchingPrice([base], want)?.id).toBe("pri_ok");
  });

  it.each([
    ["archived", { status: "archived" }],
    ["different amount", { unit_price: { amount: "1400", currency_code: "USD" } }],
    ["other currency", { unit_price: { amount: "1500", currency_code: "EUR" } }],
    ["yearly cycle", { billing_cycle: { interval: "year", frequency: 1 } }],
    ["other plan", { custom_data: { plan: "business", interval: "monthly" } }],
    ["no custom data", { custom_data: null }],
  ])("ignores a price that differs: %s", (_, change) => {
    expect(findMatchingPrice([{ ...base, ...change } as ExistingPrice], want)).toBeUndefined();
  });
});

describe("allowsMultipleUnits", () => {
  const price = (quantity: ExistingPrice["quantity"]): ExistingPrice => ({
    id: "pri_1",
    status: "active",
    unit_price: { amount: "1500", currency_code: "USD" },
    billing_cycle: { interval: "month", frequency: 1 },
    quantity,
  });

  it("flags Paddle's default 1–100 (checkout would show a quantity picker) and a missing range", () => {
    expect(allowsMultipleUnits(price({ minimum: 1, maximum: 100 }))).toBe(true);
    expect(allowsMultipleUnits(price(null))).toBe(true);
  });

  it("accepts exactly one unit", () => {
    expect(allowsMultipleUnits(price(SINGLE_QUANTITY))).toBe(false);
  });
});

describe("setEnvValues", () => {
  const file = [
    "# header",
    "PADDLE_API_KEY=keep-me",
    "PADDLE_PRICE_PRO_MONTHLY=      # pri_… ids",
    "AI_MODEL=",
    "",
  ].join("\n");

  it("fills existing keys, keeps trailing comments and every other value", () => {
    const out = setEnvValues(file, { PADDLE_PRICE_PRO_MONTHLY: "pri_123" });
    expect(out).toBe(
      [
        "# header",
        "PADDLE_API_KEY=keep-me",
        "PADDLE_PRICE_PRO_MONTHLY=pri_123  # pri_… ids",
        "AI_MODEL=",
        "",
      ].join("\n"),
    );
  });

  it("appends keys the file doesn't have yet", () => {
    expect(setEnvValues(file, { PADDLE_WEBHOOK_SECRET: "pdl_ntfset_x" })).toMatch(
      /AI_MODEL=\nPADDLE_WEBHOOK_SECRET=pdl_ntfset_x\n$/,
    );
  });

  it("keeps Windows line endings", () => {
    const crlf = file.replace(/\n/g, "\r\n");
    const out = setEnvValues(crlf, { AI_MODEL: "x" });
    expect(out).toContain("AI_MODEL=x\r\n");
    expect(out.replace(/\r\n/g, "")).not.toContain("\n");
  });
});
