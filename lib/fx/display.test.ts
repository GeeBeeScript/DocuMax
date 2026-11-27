import { describe, expect, it } from "vitest";
import { cents } from "@/lib/calc/money";
import { displayPrice } from "./display";

const rates = {
  updatedAt: "2026-11-26T00:00:00.000Z",
  rates: { USD: 1_000_000, EUR: 920_000, NGN: 1_532_420_000 },
};

describe("displayPrice", () => {
  it("shows USD exactly", () => {
    expect(displayPrice(cents(1500), "USD", rates)).toEqual({
      text: "$15",
      currency: "USD",
      approximate: false,
    });
    expect(displayPrice(cents(1250), "USD", rates).text).toBe("$12.50");
  });

  it("estimates other currencies in whole units", () => {
    expect(displayPrice(cents(1500), "EUR", rates)).toEqual({
      text: "≈ €14",
      currency: "EUR",
      approximate: true,
    });
    expect(displayPrice(cents(4500), "NGN", rates).text).toBe("≈ ₦68,959");
  });

  it("falls back to USD without a rate; free stays free in any currency", () => {
    expect(displayPrice(cents(1500), "GBP", rates).text).toBe("$15");
    expect(displayPrice(cents(1500), "EUR", null).text).toBe("$15");
    expect(displayPrice(cents(0), "EUR", rates)).toEqual({ text: "€0", currency: "EUR", approximate: false });
  });
});
