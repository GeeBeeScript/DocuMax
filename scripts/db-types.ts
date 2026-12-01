import { spawnSync } from "node:child_process";
import { writeGeneratedTypes } from "./db-types-file";
import { nodeBin } from "./node-bin";

/**
 * `npm run db:types` — regenerate `lib/supabase/database.types.ts` from the local database (run after
 * `npm run db:reset`). Cross-platform: runs the Supabase CLI and Prettier through `node`, no shell utilities.
 */
const TARGET = "lib/supabase/database.types.ts";

function run(pkg: string, args: string[], capture: boolean): string {
  const result = spawnSync(process.execPath, [nodeBin(pkg), ...args], {
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${pkg} ${args.join(" ")} exited with code ${result.status}`);
  return result.stdout ?? "";
}

try {
  writeGeneratedTypes(TARGET, {
    generate: () => run("supabase", ["gen", "types", "typescript", "--local"], true),
    format: (path) => void run("prettier", ["--write", path], false),
  });
  console.log(`✔ wrote ${TARGET}`);
} catch (error) {
  console.error(`✖ db:types failed: ${error instanceof Error ? error.message : String(error)}`);
  console.error("  Is local Supabase running? Start Docker, then `npm run db:start`.");
  process.exit(1);
}
