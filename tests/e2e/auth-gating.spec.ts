import { test, expect } from "@playwright/test";

test("public landing renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Veil Studio" })).toBeVisible();
});

test("protected studio route redirects to sign-in when signed out", async ({ page }) => {
  await page.goto("/studio");
  // Clerk redirects unauthenticated users to its sign-in flow.
  await expect(page).not.toHaveURL(/\/studio$/);
});
