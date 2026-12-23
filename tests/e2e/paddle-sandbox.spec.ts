import { expect, test } from "@playwright/test";
import { orgOfOwner } from "./support/admin";
import { expectCurrentPlan, paddleSandbox, payInCheckout, watchCheckoutConsole } from "./support/paddle";
import { createClient } from "@supabase/supabase-js";

/**
 * Paddle billing against the REAL Paddle sandbox (opt-in - skipped unless PADDLE_E2E_URL is set).
 *
 * Paddle must reach the app over https, so run the app behind a tunnel and point Paddle at it first:
 *   cloudflared tunnel --url http://localhost:3000            → https://<name>.trycloudflare.com
 *   npm run paddle:setup -- --app-url https://<name>.trycloudflare.com
 *   NEXT_PUBLIC_APP_URL=https://<name>.trycloudflare.com npm run build && …start   (or dev)
 *   PADDLE_E2E_URL=https://<name>.trycloudflare.com npx playwright test tests/e2e/paddle-sandbox.spec.ts
 *
 * Covers: trial → subscribe to Pro in Paddle's checkout (test card) → webhook updates the plan; change interval and
 * plan in place; customer portal; cancellation at period end. Each run signs up a fresh user (new trial).
 */
const BASE = process.env.PADDLE_E2E_URL;
test.skip(!BASE, "set PADDLE_E2E_URL to the https tunnel URL to run against the Paddle sandbox");
test.use({ baseURL: BASE });

test("trial → Pro via Paddle checkout → yearly → Business → portal → cancel at period end", async ({
  page,
}) => {
  test.setTimeout(10 * 60_000);
  const problems = watchCheckoutConsole(page);
  const email = `paddle-e2e-${Date.now()}@example.test`;

  await page.goto("/signup");
  await page.getByLabel("Full name").fill("Paddle E2E");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill("correct-horse-9");
  await page.getByRole("button", { name: "Sign up free" }).click();
  await page.getByLabel("Organization name").fill("Paddle E2E Co");
  await page.getByText("Properties", { exact: true }).click();
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page).toHaveURL(/\/onboarding\/invite$/);

  // 1. On the free trial of Pro, the owner can subscribe to Pro itself.
  await page.goto("/app/settings/billing");
  await expect(page.getByRole("region", { name: "Current plan" })).toContainText("Free trial ends");
  await page.getByRole("button", { name: "Subscribe to Pro" }).click();
  await payInCheckout(page, email);
  await expect(page).toHaveURL(/\/app\/settings\/billing\?checkout=success/, { timeout: 120_000 });
  await expectCurrentPlan(page, ["Pro", "Active", /Renews/]);
  await page.goto("/app/settings/billing?checkout=success");
  await expect(page.getByRole("heading", { name: "Welcome to Pro!" })).toBeVisible();
  expect(problems, "checkout console problems").toEqual([]);

  // 2. Same plan, other interval: changed in place (no second checkout).
  await page.getByRole("radio", { name: "Yearly" }).click();
  await page.getByRole("button", { name: "Switch to yearly billing" }).click();
  await expect(page).toHaveURL(/\?changed=1$/, { timeout: 60_000 });
  // Renews a year from now (a monthly renewal can also fall in next year, so check month + year).
  const inAYear = new Date();
  inAYear.setUTCFullYear(inAYear.getUTCFullYear() + 1);
  const monthYear = new RegExp(
    `${inAYear.toLocaleString("en-US", { month: "short", timeZone: "UTC" })} \\d+, ${inAYear.getUTCFullYear()}`,
  );
  await expectCurrentPlan(page, ["Pro", "Active", monthYear]);

  // 3. Upgrade in place.
  await page.getByRole("radio", { name: "Yearly" }).click();
  await page.getByRole("button", { name: "Upgrade to Business" }).click();
  await expect(page).toHaveURL(/\?changed=1$/, { timeout: 60_000 });
  await expectCurrentPlan(page, ["Business", "Active"]);

  // 4. Customer portal.
  await page.getByRole("button", { name: "Manage billing" }).click();
  await expect(page).toHaveURL(/customer-portal\.paddle\.com/, { timeout: 60_000 });

  // 5. Cancel at period end - what the portal's "Cancel subscription" does - then the app shows "Ends …".
  const orgId = await orgOfOwner(email);
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data: sub } = await db
    .from("subscriptions")
    .select("billing_subscription_id")
    .eq("org_id", orgId)
    .single();
  await paddleSandbox(`/subscriptions/${sub!.billing_subscription_id}/cancel`, {
    method: "POST",
    body: { effective_from: "next_billing_period" },
  });
  await page.goto("/app/settings/billing");
  await expectCurrentPlan(page, ["Business", /Ends .* you'll move to Free/]);
});
