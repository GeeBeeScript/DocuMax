import { describe, expect, it } from "vitest";
import { DEMO_TTL_HOURS, demoEmail, demoExpiry, isDemoEmail } from "./config";

describe("demo config", () => {
  it("recognises only demo addresses", () => {
    expect(isDemoEmail(demoEmail("abc123"))).toBe(true);
    expect(isDemoEmail("Visitor-1@DEMO.DOCUMAX.TEST")).toBe(true);
    expect(isDemoEmail("owner@example.com")).toBe(false);
    expect(isDemoEmail("someone@notdemo.documax.test.evil.com")).toBe(false);
    expect(isDemoEmail(null)).toBe(false);
  });

  it("expires after the configured time", () => {
    const now = new Date("2026-12-05T10:00:00Z");
    expect(demoExpiry(now).getTime() - now.getTime()).toBe(DEMO_TTL_HOURS * 3600_000);
  });
});
