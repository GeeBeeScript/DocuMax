import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { parseRates } = await import("./rates");

describe("parseRates", () => {
  it("keeps the display currencies as micros and drops bad rates", () => {
    const rates = parseRates({
      result: "success",
      base_code: "USD",
      time_last_update_unix: 1_795_651_200,
      rates: { USD: 1, EUR: 0.92, GBP: 0.79, NGN: 1532.42, KES: -1, JPY: 150 },
    });
    expect(rates).toEqual({
      updatedAt: "2026-11-26T00:00:00.000Z",
      rates: { USD: 1_000_000, EUR: 920_000, GBP: 790_000, NGN: 1_532_420_000 },
    });
  });

  it("rejects error responses and other bases", () => {
    expect(parseRates({ result: "error", "error-type": "unknown" })).toBeNull();
    expect(
      parseRates({ result: "success", base_code: "EUR", time_last_update_unix: 1, rates: {} }),
    ).toBeNull();
    expect(parseRates("nope")).toBeNull();
  });
});
