import { expect, type Locator } from "@playwright/test";

/**
 * Click a client-side control and wait for its effect, clicking again if the first click was lost.
 *
 * In dev mode a page can be visible (server HTML) before React has hydrated it. A click on a `useState` toggle in
 * that window does nothing and Playwright doesn't retry it. On slower machines (seen on a 2-core Windows laptop)
 * that window is seconds long. `expect.toPass` retries click + check until the effect appears or time runs out.
 */
export async function clickUntil(control: Locator, effect: Locator, timeout = 30_000) {
  await expect(async () => {
    await control.click();
    await expect(effect).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout });
}
