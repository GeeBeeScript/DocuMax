import { describe, expect, it, vi } from "vitest";
import { signPaddleBody, verifyPaddleSignature } from "./paddle";

vi.mock("@/lib/env", () => ({ serverEnv: () => ({}) }));

const secret = "pdl_ntfset_secret";
const body = '{"event_id":"evt_1"}';
const now = 1_795_651_200_000;
const ts = now / 1000;

describe("verifyPaddleSignature", () => {
  it("accepts Paddle's ts;h1 header for the exact body", () => {
    expect(verifyPaddleSignature(body, signPaddleBody(body, secret, ts), secret, { now })).toBe(true);
  });

  it("accepts one valid h1 among several (secret rotation)", () => {
    const valid = signPaddleBody(body, secret, ts).split(";")[1]!;
    expect(verifyPaddleSignature(body, `ts=${ts};h1=${"0".repeat(64)};${valid}`, secret, { now })).toBe(true);
  });

  it("rejects a changed body, another secret, a missing or malformed header, and replays", () => {
    const header = signPaddleBody(body, secret, ts);
    expect(verifyPaddleSignature(`${body} `, header, secret, { now })).toBe(false);
    expect(verifyPaddleSignature(body, header, "other", { now })).toBe(false);
    expect(verifyPaddleSignature(body, null, secret, { now })).toBe(false);
    expect(verifyPaddleSignature(body, "garbage", secret, { now })).toBe(false);
    expect(verifyPaddleSignature(body, `ts=${ts};h1=zz`, secret, { now })).toBe(false);
    expect(verifyPaddleSignature(body, header, secret, { now: now + 301_000 })).toBe(false);
  });
});
