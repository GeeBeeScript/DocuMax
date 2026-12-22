import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contactEmails } from "./site";

describe("contact emails", () => {
  it("are all on our own domain", () => {
    for (const email of Object.values(contactEmails)) expect(email).toMatch(/@documax\.online$/);
  });

  it("aren't hard-coded anywhere else in content (they come from contactEmails)", () => {
    const dir = path.join(process.cwd(), "content");
    for (const file of readdirSync(dir).filter(
      (f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "site.ts",
    )) {
      expect(readFileSync(path.join(dir, file), "utf8"), file).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
    }
  });
});

describe("seller of record", () => {
  it("reads as a full sentence for the Terms and footer", async () => {
    const { operatedBy } = await import("./site");
    expect(operatedBy("Sam Example")).toBe("DocuMax is operated by Sam Example.");
  });
});
