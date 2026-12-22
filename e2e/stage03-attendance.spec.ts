import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { AUTH_FILE } from "./support/auth";
import {
  bookAppointment,
  bookingDate,
  clientIdFromList,
  createClient,
  createSpecialist,
} from "./support/fixtures";

test.use({ storageState: undefined });
// These journeys chain several full UI flows (specialist+client fixtures,
// deposit, booking, attendance, undo) against the remote test branch.
test.setTimeout(180_000);

async function authedPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  return { context, page: await context.newPage() };
}

async function openPanel(page: Page, clientName: string) {
  // Blocks from earlier test runs can overlap this one in the week column;
  // a DOM click still navigates to exactly this appointment's panel.
  await page
    .locator("a", { hasText: clientName })
    .first()
    .evaluate((el) => (el as HTMLAnchorElement).click());
}

async function attendFirstAppointment(page: Page, clientName: string, mode: "balance" | "now") {
  await openPanel(page, clientName);
  await expect(page.getByRole("dialog", { name: "تفاصيل الموعد" })).toBeVisible();
  await page.getByRole("button", { name: "حضر", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "تسجيل الحضور" });
  await expect(dialog).toBeVisible();
  if (mode === "now") {
    await dialog.getByRole("radio", { name: "دفع الآن" }).click();
  }
  await dialog.getByRole("button", { name: "تأكيد الحضور" }).click();
  await expect(dialog).toHaveCount(0);
}

test("deposit → attend from balance → ledger/balance → undo restores balance", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const date = bookingDate(3);
  try {
    const specialist = await createSpecialist(page, "و");
    const client = await createClient(page, "و");
    const clientId = await clientIdFromList(page, client);

    // Deposit 2,200 on the client profile.
    await page.goto(`/clients/${clientId}?tab=payments`);
    await page.getByRole("button", { name: /دفعة جديدة/ }).first().click();
    const payDialog = page.getByRole("dialog", { name: "تسجيل دفعة" });
    await payDialog.locator("#pay-amount").fill("2200");
    await payDialog.getByRole("button", { name: "حفظ الدفعة" }).click();
    await expect(payDialog).toHaveCount(0);
    await expect(page.locator("p.text-4xl", { hasText: "2,200" })).toBeVisible();

    // Book and attend from balance.
    await bookAppointment(page, { date, time: "14:00", client, specialist });
    await page.goto(`/calendar?view=week&date=${date}`);
    await attendFirstAppointment(page, client, "balance");
    await expect(
      page.getByRole("dialog", { name: "تفاصيل الموعد" }).getByText("حضر", { exact: true }),
    ).toBeVisible();

    // Ledger + balance on the profile.
    await page.goto(`/clients/${clientId}?tab=payments`);
    await expect(page.locator("p.text-4xl", { hasText: "1,980" })).toBeVisible();
    await expect(page.getByText("خصم جلسة")).toBeVisible();

    mkdirSync(resolve(process.cwd(), "e2e/screenshots"), { recursive: true });
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage03-payments.png") });

    // Undo from the panel restores the balance via reversal.
    await page.goto(`/calendar?view=week&date=${date}`);
    await openPanel(page, client);
    await page.getByRole("button", { name: "تراجع عن الحضور" }).click();
    await page
      .getByRole("dialog", { name: "التراجع عن تسجيل الحضور؟" })
      .getByRole("button", { name: "تراجع عن الحضور" })
      .click();
    await page.goto(`/clients/${clientId}?tab=payments`);
    await expect(page.locator("p.text-4xl", { hasText: "2,200" })).toBeVisible();
    await expect(page.getByText("تصحيح (عكس قيد)").first()).toBeVisible();
  } finally {
    await context.close();
  }
});

test("attend with insufficient balance creates debt; pay-now settles at attendance", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const date = bookingDate(10);
  try {
    const specialist = await createSpecialist(page, "ز");
    const debtor = await createClient(page, "ز1");
    const debtorId = await clientIdFromList(page, debtor);
    await bookAppointment(page, { date, time: "14:00", client: debtor, specialist });
    await page.goto(`/calendar?view=week&date=${date}`);
    await attendFirstAppointment(page, debtor, "balance");
    await page.goto(`/clients/${debtorId}?tab=payments`);
    await expect(page.locator("p.text-4xl", { hasText: "-220" })).toBeVisible();

    const payer = await createClient(page, "ز2");
    const payerId = await clientIdFromList(page, payer);
    await bookAppointment(page, { date, time: "15:00", client: payer, specialist });
    await page.goto(`/calendar?view=week&date=${date}`);
    await attendFirstAppointment(page, payer, "now");
    await page.goto(`/clients/${payerId}?tab=payments`);
    await expect(page.locator("td", { hasText: "دفع جلسة" }).first()).toBeVisible();
    await expect(page.locator("p.text-4xl", { hasText: "0 ج.م" })).toBeVisible();
  } finally {
    await context.close();
  }
});
