import { expect, test } from "@playwright/test";

import { AUTH_FILE } from "./support/auth";
import { clientIdFromList, createClient } from "./support/fixtures";

test.use({ storageState: undefined });

test("timeline works with no date range, filter submit without dates, presets, single-bound, equal dates, from>to, malformed URL, and empty range", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();

  try {
    const clientName = await createClient(page, "مسار-تاريخ");
    const clientId = await clientIdFromList(page, clientName);

    // 1. Open timeline with NO date range -> loads 200, no error, shows presets & Clear
    const res = await page.goto(`/clients/${clientId}?tab=timeline`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "حدث خطأ غير متوقع" })).toHaveCount(0);

    // 2. Submitting the timeline filter form with NO dates must NOT crash (reproduces Stage R2 bug)
    await page.getByRole("button", { name: "بحث" }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: "حدث خطأ غير متوقع" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: clientName })).toBeVisible();

    // 3. Presets exist and update URL params
    await expect(page.getByRole("button", { name: "الكل" })).toBeVisible();
    await page.getByRole("button", { name: "آخر 30 يوم" }).click();
    await expect(page).toHaveURL(/from=\d{4}-\d{2}-\d{2}/);
    await expect(page).toHaveURL(/to=\d{4}-\d{2}-\d{2}/);
    // Active filter chip visible
    await expect(page.getByTestId("timeline-active-range-chip")).toBeVisible();

    // 4. Clear button removes from/to params
    await page.getByRole("button", { name: "مسح" }).click();
    await expect(page).not.toHaveURL(/from=/);
    await expect(page).not.toHaveURL(/to=/);

    // 5. Only from
    await page.goto(`/clients/${clientId}?tab=timeline&from=2020-01-01`);
    await expect(page.getByRole("heading", { name: "حدث خطأ غير متوقع" })).toHaveCount(0);
    await expect(page.getByTestId("timeline-active-range-chip")).toBeVisible();

    // 6. Only to
    await page.goto(`/clients/${clientId}?tab=timeline&to=2030-12-31`);
    await expect(page.getByRole("heading", { name: "حدث خطأ غير متوقع" })).toHaveCount(0);
    await expect(page.getByTestId("timeline-active-range-chip")).toBeVisible();

    // 7. Equal dates (single day) with zero events -> empty state, not an error
    await page.goto(`/clients/${clientId}?tab=timeline&view=list&from=2020-01-01&to=2020-01-01`);
    await expect(page.getByRole("heading", { name: "حدث خطأ غير متوقع" })).toHaveCount(0);
    await expect(page.getByText("لا توجد أحداث مسجلة")).toBeVisible();

    // 8. from > to -> Arabic validation message, no crash
    await page.goto(`/clients/${clientId}?tab=timeline&from=2026-12-20&to=2026-12-01`);
    await expect(page.getByRole("heading", { name: "حدث خطأ غير متوقع" })).toHaveCount(0);
    await expect(page.locator('p[role="alert"]')).toContainText("تاريخ البداية");

    // 9. Malformed dates in URL -> ignored safely, never 500
    for (const bad of [
      `/clients/${clientId}?tab=timeline&from=garbage&to=not-a-date`,
      `/clients/${clientId}?tab=timeline&from=9999-99-99&to=2026-02-31`,
      `/clients/${clientId}?tab=timeline&types=attended&types=payment`,
    ]) {
      const r = await page.goto(bad);
      expect(r?.status(), bad).toBe(200);
      await expect(page.getByRole("heading", { name: "حدث خطأ غير متوقع" })).toHaveCount(0);
    }

    // 10. Other date-filter screens never crash on malformed params
    for (const route of [
      "/calendar?view=week&date=9999-99-99",
      "/calendar?view=day&date=2026-02-31&spec=a&spec=b",
      "/followups?week=9999-99-99",
      "/finance?tab=today&date=9999-99-99",
      "/finance?tab=revenue&range=custom&from=9999-99-99&to=garbage",
      "/audit?from=9999-99-99&to=garbage",
    ]) {
      const r = await page.goto(route);
      expect(r?.status(), route).toBe(200);
      await expect(page.getByRole("heading", { name: "حدث خطأ غير متوقع" })).toHaveCount(0);
    }
  } finally {
    await context.close();
  }
});
