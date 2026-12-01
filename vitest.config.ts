import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

/**
 * Slow tests (`*.slow.test.ts`: real OCR + Chromium PDF renders) run only in "slow" mode:
 * `npm run test:slow` → `vitest run --mode slow …`. A CLI flag rather than an env-var prefix so the script
 * works in cmd.exe on Windows as well as in POSIX shells. `SLOW_TESTS=1` is still honoured.
 */
export function includeSlowTests(
  mode: string | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return mode === "slow" || Boolean(env.SLOW_TESTS);
}

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./tests/setup/vitest.setup.ts"],
    include: ["**/*.test.{ts,tsx}"],
    exclude: [
      "node_modules",
      ".next",
      "tests/e2e/**",
      "tests/integration/**",
      ...(includeSlowTests(mode) ? [] : ["**/*.slow.test.ts"]),
    ],
    css: false,
  },
}));
