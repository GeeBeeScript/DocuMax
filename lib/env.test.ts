// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { looksMasked } from "./masked-secret";

const VALID = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiJ9.e30.sig",
  SUPABASE_SERVICE_ROLE_KEY: "eyJhbGciOiJIUzI1NiJ9.e30.other",
};

describe("looksMasked", () => {
  it.each([
    ["eyJhbGciOiJI••••", true],
    ["sb_secret_●●●", true],
    ["sb_publishable_abc…", true],
    ["sk-****", true],
    ["eyJhbGciOiJIUzI1NiJ9.e30.sig", false],
    ["sb_secret_N7UND0UgjKTVK", false],
    ["a*b", false],
  ])("%j → %s", (value, masked) => {
    expect(looksMasked(value)).toBe(masked);
  });

  it("treats a missing value as not masked (presence is checked separately)", () => {
    expect(looksMasked(undefined)).toBe(false);
  });
});

describe("env validation rejects masked Supabase keys", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllEnvs());

  function stub(env: Record<string, string>) {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  }

  it("accepts real keys", async () => {
    stub(VALID);
    const { clientEnv, serverEnv } = await import("./env");
    expect(clientEnv().NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe(VALID.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    expect(serverEnv().SUPABASE_SERVICE_ROLE_KEY).toBe(VALID.SUPABASE_SERVICE_ROLE_KEY);
  });

  it("names the masked key and explains the fix, without echoing the value", async () => {
    stub({ ...VALID, SUPABASE_SERVICE_ROLE_KEY: "eyJhbGciOiJI••••••" });
    const { serverEnv } = await import("./env");
    let message = "";
    try {
      serverEnv();
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/SUPABASE_SERVICE_ROLE_KEY: looks masked/);
    expect(message).toContain("npm run env:local");
    expect(message).not.toContain("eyJhbGciOiJI");
  });

  it("treats empty values (KEY= in .env.local) as unset so defaults and optionals apply", async () => {
    stub({
      ...VALID,
      AI_MODEL: "",
      AI_EFFORT: "",
      AI_PROVIDER: "",
      NEXT_PUBLIC_APP_URL: "",
      PADDLE_API_KEY: "",
    });
    const { clientEnv, serverEnv } = await import("./env");
    const env = serverEnv();
    expect(env.AI_MODEL).toBeUndefined();
    expect(env.AI_EFFORT).toBeUndefined();
    expect(env.AI_PROVIDER).toBe("openrouter");
    expect(env.PADDLE_API_KEY).toBeUndefined();
    expect(clientEnv().NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
  });

  it("still requires the Supabase keys (empty = missing)", async () => {
    stub({ ...VALID, SUPABASE_SERVICE_ROLE_KEY: "" });
    const { serverEnv } = await import("./env");
    expect(() => serverEnv()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("checks the public anon key too", async () => {
    stub({ ...VALID, NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_•••" });
    const { clientEnv } = await import("./env");
    expect(() => clientEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY: looks masked/);
  });
});
