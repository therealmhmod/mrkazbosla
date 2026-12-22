import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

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

const today = bookingDate(0);

test("dashboard reflects today's data and its quick-attend works", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  try {
    const specialist = await createSpecialist(page, "ت");
    const client = await createClient(page, "ت");
    const clientId = await clientIdFromList(page, client);

    await page.goto(`/clients/${clientId}?tab=payments`);
    await page.getByRole("button", { name: /دفعة جديدة/ }).first().click();
    const payDialog = page.getByRole("dialog", { name: "تسجيل دفعة" });
    await payDialog.locator("#pay-amount").fill("700");
    await payDialog.getByRole("button", { name: "حفظ الدفعة" }).click();
    await expect(payDialog).toHaveCount(0);

    await bookAppointment(page, { date: today, time: "10:00", client, specialist });

    await page.goto("/");
    await expect(page.getByText("مواعيد اليوم").first()).toBeVisible();
    const row = page.locator("tr", { hasText: client }).first();
    await expect(row).toBeVisible();
    await expect(row.getByText("مجدول")).toBeVisible();

    // Quick-attend straight from the dashboard row.
    await row.getByRole("button", { name: "حضر", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "تسجيل الحضور" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "تأكيد الحضور" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("tr", { hasText: client }).first().getByText("حضر").first()).toBeVisible();

    // Debtor appears in the owing card/list.
    const debtor = await createClient(page, "ت2");
    await bookAppointment(page, { date: today, time: "14:00", client: debtor, specialist });
    await page.goto("/");
    await page.locator("tr", { hasText: debtor }).first().getByRole("button", { name: "حضر", exact: true }).click();
    const dialog2 = page.getByRole("dialog", { name: "تسجيل الحضور" });
    await dialog2.getByRole("button", { name: "تأكيد الحضور" }).click();
    await expect(dialog2).toHaveCount(0);
    await expect(page.locator("a", { hasText: debtor }).first()).toBeVisible();
  } finally {
    await context.close();
  }
});

test("audit log shows recorded actions; global search finds clients", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  try {
    const client = await createClient(page, "ث");

    await page.goto("/audit");
    await expect(page.getByRole("heading", { name: "سجل التدقيق" })).toBeVisible();
    await expect(page.locator("td", { hasText: "إنشاء عميل" }).first()).toBeVisible();

    // Global search in the top bar (also exercises Ctrl+K focus handling).
    await page.keyboard.press("Control+k");
    await page.getByPlaceholder("ابحث باسم العميل أو رقم الهاتف…").fill(client);
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/clients\?q=/);
    await expect(page.locator("td", { hasText: client }).first()).toBeVisible();
  } finally {
    await context.close();
  }
});
