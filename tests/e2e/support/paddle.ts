import { expect, type Page } from "@playwright/test";
import { config } from "dotenv";

/**
 * Helpers for the opt-in Paddle sandbox E2E (paddle-sandbox.spec.ts). They drive Paddle's real checkout overlay and
 * call the sandbox API with PADDLE_API_KEY from .env.local. Never used against production.
 */
config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

/** Paddle's documented sandbox test card. */
export const TEST_CARD = { number: "4242 4242 4242 4242", expiry: "12/30", cvv: "100" };

export async function paddleSandbox<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  if (process.env.PADDLE_ENVIRONMENT !== "sandbox")
    throw new Error("Paddle E2E runs against the sandbox only");
  const res = await fetch(`https://sandbox-api.paddle.com${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${process.env.PADDLE_API_KEY}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: { code?: string } };
  if (!res.ok)
    throw new Error(`Paddle ${init.method ?? "GET"} ${path} → ${res.status} ${json.error?.code ?? ""}`);
  return json.data as T;
}

/**
 * Pays in the Paddle overlay that /app/checkout opens: email + country, then the test card. Also asserts the
 * checkout offers no quantity picker (one plan per organization).
 */
export async function payInCheckout(page: Page, email: string) {
  await expect(page).toHaveURL(/\/app\/checkout\?_ptxn=txn_/, { timeout: 60_000 });
  const co = page.frameLocator("iframe[name=paddle_frame]");
  await co.locator("[data-testid=authenticationEmailInput]").fill(email, { timeout: 60_000 });
  await expect(co.locator("[data-testid$=-qpicker-input]")).toHaveCount(0);
  await co.locator("[data-testid=countriesSelect]").selectOption("US");
  const zip = co.locator("[data-testid=postcodeInput]");
  if (await zip.count()) await zip.fill("10001");
  await co.locator("[data-testid=combinedAuthenticationLocationFormSubmitButton]").click();
  await co.locator("[data-testid=cardNumberInput]").fill(TEST_CARD.number, { timeout: 60_000 });
  await co.locator("[data-testid=cardholderNameInput]").fill("Sandbox Tester");
  await co.locator("[data-testid=expiryDateField]").fill(TEST_CARD.expiry);
  await co.locator("[data-testid=cardVerificationValueInput]").fill(TEST_CARD.cvv);
  await co.locator("[data-testid=cardPaymentFormSubmitButton]").click();
}

/**
 * The plan only changes when Paddle's signed webhook lands, so reload the billing page until the "Current plan"
 * card shows every expected text (or time runs out).
 */
export async function expectCurrentPlan(page: Page, texts: (string | RegExp)[], timeout = 120_000) {
  await expect(async () => {
    await page.goto("/app/settings/billing");
    const card = page.getByRole("region", { name: "Current plan" });
    for (const t of texts) await expect(card).toContainText(t, { timeout: 2_000 });
  }).toPass({ timeout, intervals: [3_000] });
}

/** Console problems that mean the checkout is degraded (CSP blocks, Payment Request API blocked). */
export function watchCheckoutConsole(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => {
    const text = m.text();
    if (m.type() !== "error") return;
    if (/Content Security Policy.*paddle|Permissions policy violation: payment/i.test(text)) {
      problems.push(text.replace(/(eyJ|pdl_|test_|live_)[A-Za-z0-9_.\-]{6,}/g, "$1[redacted]").slice(0, 200));
    }
  });
  return problems;
}
