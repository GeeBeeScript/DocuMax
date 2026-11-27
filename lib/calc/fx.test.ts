import { describe, expect, it } from "vitest";
import { cents } from "./money";
import { convertCents, rateToMicros, roundToWholeUnits } from "./fx";

describe("fx", () => {
  it("turns provider rates into integer micros", () => {
    expect(rateToMicros(0.92)).toBe(920_000);
    expect(rateToMicros(1532.416718)).toBe(1_532_416_718);
    expect(rateToMicros(1)).toBe(1_000_000);
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 0.0000001]) {
      expect(rateToMicros(bad)).toBeNull();
    }
  });

  it("converts exactly with half-away-from-zero rounding", () => {
    expect(convertCents(cents(1500), 920_000)).toBe(1380); // $15 → €13.80
    expect(convertCents(cents(1500), 1_532_416_718)).toBe(2_298_625); // $15 → ₦22,986.25
    expect(convertCents(cents(1), 500_000)).toBe(1); // 0.5 rounds up
    expect(convertCents(cents(-1), 500_000)).toBe(-1);
    expect(convertCents(cents(0), 920_000)).toBe(0);
    // Large values stay exact (no float drift).
    expect(convertCents(cents(9_007_199_254), 1_000_000)).toBe(9_007_199_254);
  });

  it("rounds estimates to whole units", () => {
    expect(roundToWholeUnits(cents(1380))).toBe(1400);
    expect(roundToWholeUnits(cents(1349))).toBe(1300);
    expect(roundToWholeUnits(cents(1350))).toBe(1400);
    expect(roundToWholeUnits(cents(-1350))).toBe(-1400);
    expect(roundToWholeUnits(cents(2_298_625))).toBe(2_298_600);
  });
});
