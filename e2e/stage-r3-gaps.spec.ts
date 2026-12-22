import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { AUTH_FILE, expectNoHorizontalOverflow } from "./support/auth";

test.use({ storageState: undefined });

test("Stage R3: attendance report tab, quick payment dialog, client search API auth, and followups specialist auto-filter", async ({
  browser,
}) => {
  test.setTimeout(90_000);

  // 1. Unauthenticated /api/clients/search returns 401
  const anon = await browser.newContext({ storageState: undefined });
  const anonPage = await anon.newPage();
  const unauthRes = await anonPage.request.get("/api/clients/search?q=test");
  expect(unauthRes.status()).toBe(401);
  await anon.close();

  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  try {
    // 2. Authenticated /api/clients/search returns 200 JSON array
    const searchRes = await page.request.get("/api/clients/search?q=");
    expect(searchRes.status()).toBe(200);
    const searchBody = (await searchRes.json()) as { clients?: unknown[] };
    expect(Array.isArray(searchBody.clients)).toBe(true);

    // 3. Finance attendance report tab renders cleanly at 1280px and 390px
    const attRes = await page.goto("/finance?tab=attendance", { waitUntil: "networkidle" });
    expect(attRes?.status()).toBe(200);
    await expect(page.getByRole("link", { name: "تقرير الحضور" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("نسبة الحضور").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
    mkdirSync(resolve(process.cwd(), "e2e/screenshots"), { recursive: true });
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage-r3-attendance-1280.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage-r3-attendance-390.png") });
    await page.setViewportSize({ width: 1280, height: 800 });

    // 4. /finance?newPayment=1 auto-opens Quick Payment dialog
    await page.goto("/finance?newPayment=1", { waitUntil: "networkidle" });
    await expect(page.getByRole("dialog", { name: "دفعة جديدة" })).toBeVisible();
    await page.getByRole("button", { name: "إلغاء" }).click();
    await expect(page.getByRole("dialog", { name: "دفعة جديدة" })).toHaveCount(0);

    // 5. Follow-ups specialist filter auto-submits on change
    await page.goto("/followups", { waitUntil: "networkidle" });
    const specSelect = page.locator('select[name="specialistId"]');
    const options = await specSelect.locator("option").all();
    if (options.length > 1) {
      const val = await options[1]!.getAttribute("value");
      if (val) {
        await specSelect.selectOption(val);
        await expect(page).toHaveURL(new RegExp(`specialistId=${val}`));
      }
    }
  } finally {
    await context.close();
  }
});
