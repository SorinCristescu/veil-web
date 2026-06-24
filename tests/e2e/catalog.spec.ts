import { test, expect } from "@playwright/test";

test("public games catalog renders without auth", async ({ page }) => {
  await page.goto("/games");
  await expect(page.getByRole("heading", { name: /^Games$/ })).toBeVisible();
});
