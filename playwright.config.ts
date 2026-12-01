import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests. Run: `npm run e2e`. Needs local Supabase (`npx supabase start`) and Redis
 * (`docker compose up -d redis`); Playwright starts the web app and the worker (fast stub steps).
 */
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  // Locally the dev server compiles each route on first request while Supabase (Docker), the worker (OCR) and
  // the browser share one machine. On a 2-core laptop, parallel tests starved each other and first hits exceeded
  // the 5 s/30 s defaults, so local runs are serial with longer timeouts. CI keeps the defaults.
  // Override the worker count with PW_WORKERS on a faster machine.
  ...(CI
    ? {}
    : { workers: Number(process.env.PW_WORKERS ?? 1), timeout: 120_000, expect: { timeout: 20_000 } }),
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    ...(process.env.E2E_BASE_URL
      ? []
      : [
          {
            command: "npm run dev",
            // Many sign-ups from one IP in a minute: the per-IP auth limit would trip (it's unit-tested instead).
            env: { RATE_LIMIT_DISABLED: "1" },
            url: "http://localhost:3000",
            reuseExistingServer: true,
            // Generous: on slower Windows machines the first Turbopack compile alone can take minutes.
            timeout: 240_000,
          },
        ]),
    {
      // A second worker next to one you already run is harmless: BullMQ consumers share the queue.
      command: "npm run worker:start",
      // Deterministic dev model: E2E needs no AI key and never calls a paid API.
      // One OCR thread locally: tests run serially, and two Tesseract threads competed with the dev server.
      env: { STUB_STEP_MS: "150", AI_PROVIDER: "mock", ...(CI ? {} : { OCR_WORKERS: "1" }) },
      wait: { stdout: /worker started/ },
      // Starts alongside the dev server; loading TypeScript + two Tesseract OCR workers took >60 s on Windows.
      timeout: 180_000,
      name: "worker",
    },
  ],
});
