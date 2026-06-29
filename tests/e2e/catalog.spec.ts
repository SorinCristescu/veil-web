import { test, expect } from "@playwright/test";

test("public games catalog renders without auth", async ({ page }) => {
  await page.goto("/games");
  await expect(page.getByRole("heading", { name: /^Games$/ })).toBeVisible();
});

test("unknown game id returns 404", async ({ page }) => {
  const res = await page.goto("/games/00000000-0000-0000-0000-000000000000");
  expect(res?.status()).toBe(404);
});

test("catalog renders cards even when games have no cover image", async ({ page }) => {
  await page.goto("/games");
  await expect(page.getByRole("heading", { name: /^Games$/ })).toBeVisible();
  // at least one card link present (seeded games, no covers) — no broken <img> required
  await expect(page.locator("a.cat-card").first()).toBeVisible();
});
