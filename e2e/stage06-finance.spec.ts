import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

import { AUTH_FILE } from "./support/auth";
import {
  bookAppointment,
  bookingDate,
  clientIdFromList,
  createClient,
  createSpecialist,
} from "./support/fixtures";

test.use({ storageState: undefined });
test.setTimeout(240_000);

async function authedPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  return { context, page: await context.newPage() };
}

async function attend(page: Page, clientName: string, timeLabel: string) {
  await page
    .locator("a", { hasText: clientName })
    .filter({ hasText: timeLabel })
    .first()
    .evaluate((el) => (el as HTMLAnchorElement).click());
  await expect(page.getByRole("dialog", { name: "تفاصيل الموعد" })).toBeVisible();
  await page.getByRole("button", { name: "حضر", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "تسجيل الحضور" });
  await dialog.getByRole("button", { name: "تأكيد الحضور" }).click();
  await expect(dialog).toHaveCount(0);
}

test("specialist statement: earned, payout reduces remaining, CSV downloads", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const date = bookingDate(0);
  try {
    const specialist = await createSpecialist(page, "ق");
    const client = await createClient(page, "ق");
    const clientId = await clientIdFromList(page, client);

    // Deposit so attendance charges from balance.
    await page.goto(`/clients/${clientId}?tab=payments`);
    await page.getByRole("button", { name: /دفعة جديدة/ }).first().click();
    const payDialog = page.getByRole("dialog", { name: "تسجيل دفعة" });
    await payDialog.locator("#pay-amount").fill("2200");
    await payDialog.getByRole("button", { name: "حفظ الدفعة" }).click();
    await expect(payDialog).toHaveCount(0);

    await bookAppointment(page, { date, time: "10:00", client, specialist });
    await page.goto(`/calendar?view=week&date=${date}`);
    await attend(page, client, "10:00");
    await bookAppointment(page, { date, time: "14:00", client, specialist });
    await page.goto(`/calendar?view=week&date=${date}`);
    await attend(page, client, "14:00");

    // Specialist profile → statement tab (month preset includes today).
    await page.goto("/specialists");
    await page.getByRole("link", { name: specialist }).first().click();
    await page.getByRole("link", { name: "كشف الحساب" }).click();
    await expect(page.getByText("إجمالي المستحق")).toBeVisible();
    // Two sessions × fixed share 100 = 200 earned.
    await expect(page.locator("p.text-2xl", { hasText: "200 ج.م" }).first()).toBeVisible();

    // Record a payout of 50 → remaining (range) becomes 150.
    await page.getByRole("button", { name: "تسجيل دفعة للأخصائي" }).click();
    const payoutDialog = page.getByRole("dialog", { name: "تسجيل دفعة للأخصائي" });
    await payoutDialog.locator("#payout-amount").fill("50");
    await payoutDialog.getByRole("button", { name: "حفظ الدفعة" }).click();
    await expect(payoutDialog).toHaveCount(0);
    await expect(page.locator("p.text-2xl", { hasText: "150 ج.م" }).first()).toBeVisible();

    // CSV download contains the client and the session rows.
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "تصدير CSV" }).click();
    const download = await downloadPromise;
    const path = await download.path();
    const content = readFileSync(path, "utf8");
    expect(content).toContain(client);
    expect(content).toContain("جلسة تعديل سلوك");
  } finally {
    await context.close();
  }
});

test("finance: today's cash shows the deposit; debts list shows a debtor", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const date = bookingDate(1);
  try {
    const specialist = await createSpecialist(page, "ر");
    const client = await createClient(page, "ر");
    const clientId = await clientIdFromList(page, client);

    await page.goto(`/clients/${clientId}?tab=payments`);
    await page.getByRole("button", { name: /دفعة جديدة/ }).first().click();
    const payDialog = page.getByRole("dialog", { name: "تسجيل دفعة" });
    await payDialog.locator("#pay-amount").fill("700");
    await payDialog.getByRole("button", { name: "حفظ الدفعة" }).click();
    await expect(payDialog).toHaveCount(0);

    await page.goto("/finance?tab=today");
    await expect(page.getByText("إجمالي تحصيل اليوم")).toBeVisible();
    await expect(page.locator("td", { hasText: client }).first()).toBeVisible();

    // Debtor: attend without any deposit.
    const debtor = await createClient(page, "ر2");
    await bookAppointment(page, { date, time: "10:00", client: debtor, specialist });
    await page.goto(`/calendar?view=week&date=${date}`);
    await attend(page, debtor, "10:00");

    await page.goto("/finance?tab=debts");
    await expect(page.locator("td", { hasText: debtor }).first()).toBeVisible();
    await expect(page.locator("td", { hasText: "-220" }).first()).toBeVisible();
  } finally {
    await context.close();
  }
});
