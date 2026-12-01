import { describe, expect, it } from "vitest";
import { EXTERNAL_KEYS, buildEnvFile, parseEnv, supabaseValues } from "./env-file";

const template = [
  "# --- Public ---",
  "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY=",
  "SUPABASE_SERVICE_ROLE_KEY=",
  "REDIS_URL=redis://localhost:6379",
  "AI_PROVIDER=openrouter         # openrouter | mock",
  "OPENROUTER_API_KEY=            # required for openrouter",
  "PADDLE_ENVIRONMENT=sandbox",
  "PADDLE_API_KEY=",
].join("\n");

const status = parseEnv(
  [
    'API_URL="http://127.0.0.1:54321"',
    'ANON_KEY="anon.jwt"',
    'SERVICE_ROLE_KEY="service.jwt"',
    'DB_URL="postgresql://x"',
  ].join("\n"),
);

describe("env file builder", () => {
  it("parses quotes, inline comments and comment lines", () => {
    expect(parseEnv('A="x # y"\nF=   # empty\nB=z   # note\n# C=no\nexport D=1\nE=')).toEqual({
      A: "x # y",
      F: "",
      B: "z",
      D: "1",
      E: "",
    });
  });

  it("maps supabase status and refuses when the stack isn't running", () => {
    expect(supabaseValues(status)).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon.jwt",
      SUPABASE_SERVICE_ROLE_KEY: "service.jwt",
      SUPABASE_DB_URL: "postgresql://x",
    });
    expect(() => supabaseValues({})).toThrow(/isn't running/);
  });

  it("refuses masked keys from supabase status and names them (never the values)", () => {
    const masked = { ...status, ANON_KEY: "eyJhbGciOiJI••••", SERVICE_ROLE_KEY: "sb_secret_****" };
    expect(() => supabaseValues(masked)).toThrow(/masked values for ANON_KEY, SERVICE_ROLE_KEY/);
    try {
      supabaseValues(masked);
    } catch (e) {
      expect((e as Error).message).not.toContain("eyJhbGciOiJI");
    }
  });

  it("fresh file: supabase keys filled, template defaults, mock AI without a key, external keys listed", () => {
    const { text, missing } = buildEnvFile(template, supabaseValues(status), {});
    const env = parseEnv(text);
    expect(env).toMatchObject({
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon.jwt",
      SUPABASE_SERVICE_ROLE_KEY: "service.jwt",
      REDIS_URL: "redis://localhost:6379",
      AI_PROVIDER: "mock",
      PADDLE_ENVIRONMENT: "sandbox",
    });
    expect(text).toContain("# --- Public ---");
    expect(text).toContain("# required for openrouter");
    expect(missing).toEqual([...EXTERNAL_KEYS]);
  });

  it("re-run keeps your own values, refreshes supabase, keeps unknown keys", () => {
    const current = {
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "old",
      OPENROUTER_API_KEY: "sk-or-mine",
      PADDLE_API_KEY: "pdl_mine",
      MY_FLAG: "a b",
    };
    const { text, missing } = buildEnvFile(template, supabaseValues(status), current);
    const env = parseEnv(text);
    expect(env).toMatchObject({
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon.jwt",
      OPENROUTER_API_KEY: "sk-or-mine",
      PADDLE_API_KEY: "pdl_mine",
      AI_PROVIDER: "openrouter", // a key is set, so the real provider stays the default
      MY_FLAG: "a b",
    });
    expect(missing).not.toContain("OPENROUTER_API_KEY");
    expect(missing).not.toContain("PADDLE_API_KEY");
  });
});
