// @vitest-environment node
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeGeneratedTypes } from "./db-types-file";

let dir: string;
let target: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "db-types-"));
  target = join(dir, "database.types.ts");
  writeFileSync(target, "// old types\n");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("writeGeneratedTypes", () => {
  it("replaces the file with the generated source, then formats it", () => {
    const format = vi.fn();
    writeGeneratedTypes(target, { generate: () => "export type Db = {};\n", format });
    expect(readFileSync(target, "utf8")).toBe("export type Db = {};\n");
    expect(format).toHaveBeenCalledWith(target);
    expect(readdirSync(dir)).toEqual(["database.types.ts"]);
  });

  it("overwrites an existing file (rename-over works on Windows too)", () => {
    writeGeneratedTypes(target, { generate: () => "v1", format: () => {} });
    writeGeneratedTypes(target, { generate: () => "v2", format: () => {} });
    expect(readFileSync(target, "utf8")).toBe("v2");
  });

  it("leaves the existing types untouched and no temp file when generation fails", () => {
    expect(() =>
      writeGeneratedTypes(target, {
        generate: () => {
          throw new Error("supabase not running");
        },
        format: () => {},
      }),
    ).toThrow("supabase not running");
    expect(readFileSync(target, "utf8")).toBe("// old types\n");
    expect(readdirSync(dir)).toEqual(["database.types.ts"]);
  });

  it("refuses empty output instead of wiping the types", () => {
    expect(() => writeGeneratedTypes(target, { generate: () => "  \n", format: () => {} })).toThrow(
      /no output/,
    );
    expect(readFileSync(target, "utf8")).toBe("// old types\n");
  });

  it("re-throws formatter failures (file written, temp file gone)", () => {
    expect(() =>
      writeGeneratedTypes(target, {
        generate: () => "export type Db = {};",
        format: () => {
          throw new Error("prettier failed");
        },
      }),
    ).toThrow("prettier failed");
    expect(readdirSync(dir)).toEqual(["database.types.ts"]);
  });
});
