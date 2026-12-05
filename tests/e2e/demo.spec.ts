import { expect, test } from "@playwright/test";

/** Needs local Supabase + Redis; Playwright starts the worker (see playwright.config.ts). ADR-028. */

test("a visitor opens the property demo, sees sample documents processed and can leave for sign-up", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("link", { name: /Try the demo/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/demo$/);

  await page.getByRole("button", { name: "Open the property demo" }).click();
  await expect(page).toHaveURL(/\/app$/, { timeout: 60_000 });

  const banner = page.getByRole("region", { name: "Demo workspace" });
  await expect(banner).toContainText(/deleted in about \d+ hours/);

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Documents" }).click();
  // The worker renders five sample PDFs and reads them with the demo reader: two clean, three with issues.
  await expect(page.getByRole("row").filter({ hasText: "Needs review" })).toHaveCount(3, { timeout: 90_000 });
  await expect(page.getByRole("row").filter({ hasText: "Ready" })).toHaveCount(2);

  await banner.getByRole("button", { name: "Create your free account" }).click();
  await expect(page).toHaveURL(/\/signup$/);

  // The workspace is gone and the session ended: the app sends the visitor to sign in.
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login/);
});

test("the contractor demo is offered from the contractor page", async ({ page }) => {
  await page.goto("/demo?kind=job");
  await expect(page.getByRole("button", { name: "Open the contractor demo" })).toBeVisible();
});

test("a cross-site post cannot start a demo", async ({ request }) => {
  const response = await request.post("/demo/start", {
    form: { kind: "property" },
    headers: { origin: "https://evil.example" },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(403);
});
