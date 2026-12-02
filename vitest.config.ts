import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { availableParallelism } from "node:os";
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

/**
 * Local test-file parallelism: half the logical CPUs (min 1). Vitest's default (all but one) starts so many
 * jsdom + React forks at once that on a 2-core Windows laptop some missed Vitest's worker start-up deadline
 * ("Failed to start forks worker … Timeout waiting for worker to respond"). CI keeps Vitest's default.
 */
export function localMaxWorkers(
  env: Record<string, string | undefined> = process.env,
  cpus = availableParallelism(),
) {
  if (env.CI) return undefined;
  return Math.max(1, Math.floor(cpus / 2));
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
    maxWorkers: localMaxWorkers(),
  },
}));
