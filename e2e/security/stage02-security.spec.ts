import { expect, test } from "@playwright/test";

import { AUTH_FILE } from "../support/auth";

test.use({ storageState: undefined });

test("malformed calendar query params never produce a 500", async ({ browser }) => {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  const res = await page.goto("/calendar?view=week&date=garbage&appt=not-a-uuid&spec=%%");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "التقويم" })).toBeVisible();
  await context.close();
});
