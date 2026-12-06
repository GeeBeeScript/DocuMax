import { describe, expect, it } from "vitest";
import { nextFromEmailLink, safeNext } from "./middleware";

describe("safeNext", () => {
  it("keeps same-origin paths (with query)", () => {
    expect(safeNext("/invite/abc?x=1")).toBe("/invite/abc?x=1");
    expect(safeNext("/app/documents#top")).toBe("/app/documents#top");
  });

  it("returns the normalised path, never a different origin", () => {
    expect(safeNext("/app/../login")).toBe("/login");
    expect(safeNext("/%2F%2Fevil.example")).toBe("/%2F%2Fevil.example");
  });

  it.each([
    null,
    "",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/%09/evil.example".replace("%09", "\t"),
    "/app\\..\\\\evil.example",
    "javascript:alert(1)",
  ])("falls back for %s", (value) => {
    expect(safeNext(value)).toBe("/app");
  });
});

describe("nextFromEmailLink", () => {
  const app = "https://documax.online";
  const p = (query: string) => new URLSearchParams(query);

  it("uses `next`, or the `next` inside a same-origin redirect_to (as our email templates send it)", () => {
    expect(nextFromEmailLink(p("next=/invite/abc"), app)).toBe("/invite/abc");
    // Templates append redirect_to unencoded as the last parameter.
    expect(
      nextFromEmailLink(
        p("token_hash=h&type=email&redirect_to=https://documax.online/auth/confirm?next=%2Fonboarding"),
        app,
      ),
    ).toBe("/onboarding");
  });

  it("ignores other origins and junk, falling back to /app", () => {
    expect(
      nextFromEmailLink(p("redirect_to=https://evil.example/auth/confirm?next=%2Fonboarding"), app),
    ).toBe("/app");
    expect(nextFromEmailLink(p("redirect_to=http://www.documax.online"), app)).toBe("/app");
    expect(nextFromEmailLink(p("redirect_to=not a url"), app)).toBe("/app");
    expect(nextFromEmailLink(p(""), app)).toBe("/app");
  });
});
