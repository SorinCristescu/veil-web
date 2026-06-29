import { test, expect } from "@playwright/test";

test("public landing renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /The city is hiding something/i })).toBeVisible();
});

test("protected studio route redirects to sign-in when signed out", async ({ page }) => {
  await page.goto("/studio");
  // Clerk redirects unauthenticated users to its sign-in flow.
  await expect(page).not.toHaveURL(/\/studio$/);
});

test("protected merchant route redirects to sign-in when signed out", async ({ page }) => {
  await page.goto("/merchant");
  await expect(page).not.toHaveURL(/\/merchant$/);
});

test("checkout route redirects to sign-in when signed out", async ({ page }) => {
  await page.goto("/checkout/00000000-0000-0000-0000-000000000000");
  // Clerk redirects unauthenticated users away from the protected checkout route.
  await expect(page).not.toHaveURL(/\/checkout\//);
});
