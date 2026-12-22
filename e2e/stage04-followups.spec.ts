import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

import { AUTH_FILE } from "./support/auth";
import { bookAppointment, bookingDate, createClient, createSpecialist } from "./support/fixtures";

test.use({ storageState: undefined });
test.setTimeout(180_000);

async function authedPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  return { context, page: await context.newPage() };
}

test("attending creates this week's follow-up; note + done + WhatsApp link work", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  try {
    const specialist = await createSpecialist(page, "ح");
    const client = await createClient(page, "ح");
    const today = bookingDate(0);

    await bookAppointment(page, { date: today, time: "14:00", client, specialist });
    await page.goto(`/calendar?view=week&date=${today}`);
    await page
      .locator("a", { hasText: client })
      .first()
      .evaluate((el) => (el as HTMLAnchorElement).click());
    await expect(page.getByRole("dialog", { name: "تفاصيل الموعد" })).toBeVisible();
    await page.getByRole("button", { name: "حضر", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "تسجيل الحضور" });
    await dialog.getByRole("button", { name: "تأكيد الحضور" }).click();
    await expect(dialog).toHaveCount(0);

    await page.goto("/followups");
    const card = page.locator("section", { hasText: client }).first();
    await expect(card.getByText(client)).toBeVisible();
    await expect(page.getByText("تمت متابعة")).toBeVisible();

    await card.getByPlaceholder("ملاحظة المكالمة…").fill("تم الاطمئنان على الحالة في الاختبار الآلي.");
    await card.getByRole("button", { name: "تمت المتابعة" }).click();
    await expect(card.getByText("تمت", { exact: true }).first()).toBeVisible();

    await card.getByRole("button", { name: "واتساب" }).click();
    const waLink = card.locator('a[href^="https://wa.me/"]');
    await expect(waLink).toBeVisible();
    const href = await waLink.getAttribute("href");
    expect(href).toMatch(/^https:\/\/wa\.me\/201\d{9}\?text=/);
    expect(decodeURIComponent(href ?? "")).toContain("مرحباً");
  } finally {
    await context.close();
  }
});

test("settings: WhatsApp template and follow-up delay persist", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  try {
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "الإعدادات" })).toBeVisible();
    await page.locator("#set-delay").fill("2");
    await page.locator("#set-template").fill("مرحباً {client_name}، رسالة اختبار من مركز بوصلة {center_phone}");
    await page.getByRole("button", { name: "حفظ الإعدادات" }).click();
    await expect(page.getByRole("status")).toContainText("تم حفظ الإعدادات");

    await page.reload();
    await expect(page.locator("#set-delay")).toHaveValue("2");
    await expect(page.locator("#set-template")).toHaveValue(/رسالة اختبار من مركز بوصلة/);
  } finally {
    await context.close();
  }
});
