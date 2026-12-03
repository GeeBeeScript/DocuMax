// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { includeSlowTests, localMaxWorkers, localPool } from "../vitest.config";
import { nodeBin } from "./node-bin";

/**
 * npm runs scripts with cmd.exe on Windows and sh on Linux/macOS. Scripts must only use syntax both understand:
 * plain commands, `&&`, `||` (no POSIX env prefixes, shell utilities or single-quoted arguments).
 */
const scripts: Record<string, string> = JSON.parse(readFileSync("package.json", "utf8")).scripts;

const POSIX_ONLY: [RegExp, string][] = [
  [/(^|&&|\|\|)\s*[A-Z_][A-Z0-9_]*=\S*\s/, "env-var prefix (VAR=value cmd) — use a CLI flag or a tsx script"],
  [
    /(^|[\s;&|(])(mv|rm|cp|cat|mkdir|export|chmod|touch|grep|sed)\s/,
    "POSIX shell utility — use a tsx script",
  ],
  [/'/, "single quotes (cmd.exe passes them literally) — use double quotes"],
  [/\$\{?[A-Za-z_]/, "shell variable expansion — read process.env in a script"],
  [/(^|\s)>{1,2}\s*\S/, "output redirection — write the file from a script"],
];

describe("package.json scripts are cross-platform", () => {
  for (const [name, command] of Object.entries(scripts)) {
    it(`${name}`, () => {
      for (const [pattern, why] of POSIX_ONLY) {
        expect(pattern.test(command), `"${name}": ${why}\n  ${command}`).toBe(false);
      }
    });
  }
});

describe("line endings", () => {
  it("checkouts use LF on every OS (Windows autocrlf would break Prettier's format:check)", () => {
    const attributes = readFileSync(".gitattributes", "utf8");
    expect(attributes).toMatch(/^\* text=auto eol=lf$/m);
  });
});

describe("unit-test parallelism", () => {
  it("uses half the logical CPUs locally (never 0) and Vitest's default on CI", () => {
    expect(localMaxWorkers({}, 4)).toBe(2); // the 2-core / 4-thread laptop that hit worker start-up timeouts
    expect(localMaxWorkers({}, 16)).toBe(8);
    expect(localMaxWorkers({}, 1)).toBe(1);
    expect(localMaxWorkers({ CI: "true" }, 4)).toBeUndefined();
  });
});

describe("unit-test pool", () => {
  it("threads for local unit runs; forks (default) for slow tests and on CI", () => {
    expect(localPool("test", {})).toBe("threads");
    expect(localPool("slow", {})).toBeUndefined(); // Tesseract.js / Chromium hang in a worker thread
    expect(localPool("test", { SLOW_TESTS: "1" })).toBeUndefined();
    expect(localPool("test", { CI: "true" })).toBeUndefined();
  });
});

describe("slow-test switch", () => {
  it("is off by default and on in --mode slow or with SLOW_TESTS", () => {
    expect(includeSlowTests("test", {})).toBe(false);
    expect(includeSlowTests("slow", {})).toBe(true);
    expect(includeSlowTests("test", { SLOW_TESTS: "1" })).toBe(true);
  });

  it("test:slow uses the mode flag", () => {
    expect(scripts["test:slow"]).toContain("--mode slow");
  });
});

describe("nodeBin", () => {
  it.each(["prettier", "supabase", "vitest"])("resolves the %s CLI entry to an existing JS file", (pkg) => {
    const path = nodeBin(pkg);
    expect(existsSync(path)).toBe(true);
    expect(path).toMatch(/\.(c|m)?js$/);
  });

  it("throws for a package without that executable", () => {
    expect(() => nodeBin("zod")).toThrow(/no "zod" executable/);
  });
});
