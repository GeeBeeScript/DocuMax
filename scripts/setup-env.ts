import { execSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { EXTERNAL_KEYS, buildEnvFile, parseEnv, supabaseValues } from "./env-file";

/**
 * `npm run env:local` — writes `.env.local` from your running local Supabase (start it first: `npx supabase start`).
 * Safe to re-run: keys you added yourself are kept. Prints key NAMES only, never values.
 */
function main() {
  let status: string;
  try {
    status = execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch {
    throw new Error(
      "Couldn't read local Supabase. Start Docker, then run `npx supabase start` and try again.",
    );
  }
  const current = existsSync(".env.local") ? parseEnv(readFileSync(".env.local", "utf8")) : {};
  const { text, missing } = buildEnvFile(
    readFileSync(".env.example", "utf8"),
    supabaseValues(parseEnv(status)),
    current,
  );
  writeFileSync(".env.local", text, { mode: 0o600 });
  chmodSync(".env.local", 0o600); // owner-only, also when the file already existed

  console.log("✔ wrote .env.local (local Supabase keys filled in)");
  if (missing.length) {
    console.log(
      "\nOptional — add these yourself in .env.local when you have them (the app runs without them):",
    );
    for (const key of EXTERNAL_KEYS.filter((k) => missing.includes(k))) console.log(`  · ${key}`);
  }
}

try {
  main();
} catch (error) {
  console.error(`✖ ${(error as Error).message}`);
  process.exit(1);
}
