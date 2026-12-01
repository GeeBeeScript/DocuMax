import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(join(process.cwd(), "package.json"));

/**
 * Absolute path of an installed package's JavaScript CLI entry (its package.json `bin`), so scripts can run it as
 * `node <path> …`. This avoids `node_modules/.bin` shell shims (`.cmd` files on Windows need a shell to run, and
 * shells differ between cmd.exe and POSIX) and works the same on every platform.
 */
export function nodeBin(pkg: string, name: string = pkg): string {
  const manifestPath = require.resolve(`${pkg}/package.json`);
  const { bin } = require(manifestPath) as { bin?: string | Record<string, string> };
  const rel = typeof bin === "string" ? bin : bin?.[name];
  if (!rel) throw new Error(`Package "${pkg}" has no "${name}" executable`);
  return join(dirname(manifestPath), rel);
}
