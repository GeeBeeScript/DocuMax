import { existsSync, renameSync, rmSync, writeFileSync } from "node:fs";

export interface WriteTypesDeps {
  /** Returns the generated TypeScript source; throws on failure. */
  generate: () => string;
  /** Formats the file in place; throws on failure. */
  format: (path: string) => void;
}

/**
 * Replace `target` with freshly generated types without ever leaving a half-written file:
 * generate → write `<target>.tmp` → atomic rename over `target` → format. If generation or writing fails the
 * existing `target` is untouched and the temp file is removed. Errors are re-thrown for the caller to report.
 */
export function writeGeneratedTypes(target: string, { generate, format }: WriteTypesDeps): void {
  const tmp = `${target}.tmp`;
  try {
    const source = generate();
    if (!source.trim()) throw new Error("Type generation produced no output");
    writeFileSync(tmp, source);
    renameSync(tmp, target);
    format(target);
  } catch (error) {
    if (existsSync(tmp)) rmSync(tmp, { force: true });
    throw error;
  }
}
