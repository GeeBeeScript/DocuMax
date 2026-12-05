import { describe, expect, it } from "vitest";
import { INTEGRATION_TARGET_KEYS, nonLocalTargets } from "./local-target";

describe("nonLocalTargets", () => {
  it("accepts the local Supabase stack", () => {
    const env = {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      SUPABASE_DB_URL: "postgresql://postgres:postgres@localhost:54322/postgres",
    };
    expect(nonLocalTargets(env, INTEGRATION_TARGET_KEYS)).toEqual([]);
  });

  it("flags cloud projects and unparseable values", () => {
    const env = {
      NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co",
      SUPABASE_DB_URL: "postgresql://postgres.abcd:pw@aws-1-us-west-2.pooler.supabase.com:5432/postgres",
    };
    expect(nonLocalTargets(env, INTEGRATION_TARGET_KEYS)).toEqual([
      "NEXT_PUBLIC_SUPABASE_URL",
      "SUPABASE_DB_URL",
    ]);
    expect(nonLocalTargets({ SUPABASE_DB_URL: "not a url" }, ["SUPABASE_DB_URL"])).toEqual([
      "SUPABASE_DB_URL",
    ]);
  });

  it("ignores unset variables (the helpers fall back to local defaults)", () => {
    expect(nonLocalTargets({}, INTEGRATION_TARGET_KEYS)).toEqual([]);
  });
});
