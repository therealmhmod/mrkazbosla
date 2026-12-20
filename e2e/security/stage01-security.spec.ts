import { expect, test } from "@playwright/test";

import { AUTH_FILE } from "../support/auth";

test.use({ storageState: undefined });

test("signed-out access to core-data pages redirects to login", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  for (const path of [
    "/clients/new",
    "/specialists/00000000-0000-0000-0000-000000000001",
    "/services",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  await context.close();
});

test("malformed specialist id returns custom 404 (never 500) when signed in", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  await page.goto("/specialists/not-a-uuid");
  await expect(page.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
  const response = await page.request.get("/specialists/not-a-uuid");
  expect(response.status()).toBe(404);
  await context.close();
});
