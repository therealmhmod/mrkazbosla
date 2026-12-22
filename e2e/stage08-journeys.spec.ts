import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { AUTH_FILE, expectNoHorizontalOverflow } from "./support/auth";
import {
  bookAppointment,
  bookingDate,
  clientIdFromList,
  createClient,
  createSpecialist,
  selectByText,
} from "./support/fixtures";

test.use({ storageState: undefined });
test.setTimeout(300_000);

async function authedPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  return { context, page: await context.newPage() };
}

async function openPanel(page: Page, clientName: string, timeLabel?: string) {
  const block = page
    .locator("a", { hasText: clientName })
    .filter(timeLabel ? { hasText: timeLabel } : {});
  await block
    .first()
    .evaluate((el) => (el as HTMLAnchorElement).click());
  await expect(page.getByRole("dialog", { name: "تفاصيل الموعد" })).toBeVisible();
}

async function attendFromPanel(page: Page, clientName: string, timeLabel: string) {
  await openPanel(page, clientName, timeLabel);
  await page.getByRole("button", { name: "حضر", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "تسجيل الحضور" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "تأكيد الحضور" }).click();
  await expect(dialog).toHaveCount(0);
}

async function createClientWithDiscount(page: Page, label: string, discount: string): Promise<string> {
  const name = await createClient(page, label);
  // createClient already saved without discount; edit it in now.
  const id = await clientIdFromList(page, name);
  await page.goto(`/clients/${id}/edit`);
  await page.locator("#client-defaultDiscount").fill(discount);
  await page.getByRole("button", { name: "حفظ العميل" }).click();
  await page.waitForURL("**/clients");
  return name;
}

test("journey 1: register → deposit 2200 → 10 weekly sessions → attend 3 with discount → balance, follow-up, statement", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  try {
    const specialist = await createSpecialist(page, "م");
    const client = await createClientWithDiscount(page, "م", "20");
    const clientId = await clientIdFromList(page, client);
    const firstDate = bookingDate(2);

    // Deposit 2,200 on the profile.
    await page.goto(`/clients/${clientId}?tab=payments`);
    await page.getByRole("button", { name: /دفعة جديدة/ }).first().click();
    const payDialog = page.getByRole("dialog", { name: "تسجيل دفعة" });
    await payDialog.locator("#pay-amount").fill("2200");
    await payDialog.getByRole("button", { name: "حفظ الدفعة" }).click();
    await expect(payDialog).toHaveCount(0);

    // Book 10 weekly sessions at 14:00.
    await page.goto(`/calendar?view=week&date=${firstDate}`);
    await page.getByRole("link", { name: "موعد جديد" }).first().click();
    await selectByText(page, "#appt-client", client);
    await selectByText(page, "#appt-specialist", specialist);
    await selectByText(page, "#appt-service", "جلسة تعديل سلوك");
    await page.locator("#appt-date").fill(firstDate);
    await page.locator("#appt-time").fill("14:00");
    await page.getByRole("switch", { name: "تكرار أسبوعي" }).click();
    await page.locator("#appt-weeks").fill("10");
    await page.getByRole("button", { name: /حفظ 10 مواعيد/ }).click();
    await expect(page.getByRole("dialog", { name: "موعد جديد" })).toHaveCount(0);

    // Attend the first three weekly sessions (each is 200 after the 20 discount).
    for (const offset of [0, 7, 14]) {
      const d = new Date(`${firstDate}T12:00:00`);
      d.setDate(d.getDate() + offset);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      await page.goto(`/calendar?view=week&date=${yyyy}-${mm}-${dd}`);
      await attendFromPanel(page, client, "14:00");
    }

    // Balance: 2200 - 3×200 = 1600.
    await page.goto(`/clients/${clientId}?tab=payments`);
    await expect(page.locator("p.text-4xl", { hasText: "1,600" })).toBeVisible();

    // This week's follow-up list contains the client.
    await page.goto("/followups");
    await expect(page.locator("section", { hasText: client }).first()).toBeVisible();

    // Statement for the month includes all three attendances (attended_at = today).
    await page.goto("/specialists");
    await page.getByRole("link", { name: specialist }).first().click();
    await page.getByRole("link", { name: "كشف الحساب" }).click();
    await expect(page.locator("p.text-2xl", { hasText: "300 ج.م" }).first()).toBeVisible();
  } finally {
    await context.close();
  }
});

test("journey 4+5: debt then payment; two staff attending at once charge exactly once", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const date = bookingDate(4);
  try {
    const specialist = await createSpecialist(page, "ن");
    const debtor = await createClient(page, "ن");
    const debtorId = await clientIdFromList(page, debtor);

    await bookAppointment(page, { date, time: "10:00", client: debtor, specialist });
    await page.goto(`/calendar?view=week&date=${date}`);
    await attendFromPanel(page, debtor, "10:00");
    await page.goto(`/clients/${debtorId}?tab=payments`);
    await expect(page.locator("p.text-4xl", { hasText: "-220" })).toBeVisible();

    // Pay the debt.
    await page.getByRole("button", { name: /دفعة جديدة/ }).first().click();
    const payDialog = page.getByRole("dialog", { name: "تسجيل دفعة" });
    await payDialog.locator("#pay-amount").fill("220");
    await payDialog.getByRole("button", { name: "حفظ الدفعة" }).click();
    await expect(payDialog).toHaveCount(0);
    await expect(page.locator("p.text-4xl", { hasText: "0 ج.م" })).toBeVisible();

    // Two staff contexts race to attend the same appointment.
    const second = await authedPage(browser);
    try {
      const client2 = await createClient(page, "ن2");
      const client2Id = await clientIdFromList(page, client2);
      await bookAppointment(page, { date, time: "14:00", client: client2, specialist });

      for (const p of [page, second.page]) {
        await p.goto(`/calendar?view=week&date=${date}`);
        await openPanel(p, client2, "14:00");
        await p.getByRole("button", { name: "حضر", exact: true }).click();
        await expect(p.getByRole("dialog", { name: "تسجيل الحضور" })).toBeVisible();
      }
      // Staff 1 confirms first.
      await page.getByRole("dialog", { name: "تسجيل الحضور" }).getByRole("button", { name: "تأكيد الحضور" }).click();
      await expect(page.getByRole("dialog", { name: "تسجيل الحضور" })).toHaveCount(0);
      // Staff 2 confirms second → must be rejected with an Arabic error, no double charge.
      await second.page.getByRole("dialog", { name: "تسجيل الحضور" }).getByRole("button", { name: "تأكيد الحضور" }).click();
      await expect(second.page.getByRole("dialog", { name: "تسجيل الحضور" }).getByRole("alert")).toBeVisible();

      await page.goto(`/clients/${client2Id}?tab=payments`);
      await expect(page.locator("p.text-4xl", { hasText: "-220" })).toBeVisible();
    } finally {
      await second.context.close();
    }
  } finally {
    await context.close();
  }
});

test("mobile 390px: dashboard, profile, calendar day and follow-ups have no page overflow", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByText("مواعيد اليوم").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const client = await createClient(page, "ص");
    const clientId = await clientIdFromList(page, client);
    await page.goto(`/clients/${clientId}?tab=payments`);
    await expect(page.locator("p.text-4xl").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto(`/calendar?view=day&date=${bookingDate(0)}`);
    await expect(page.getByRole("heading", { name: "التقويم" })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto("/followups");
    await expect(page.getByRole("heading", { name: "المتابعة الأسبوعية" })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    mkdirSync(resolve(process.cwd(), "e2e/screenshots"), { recursive: true });
    await page.goto("/");
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage08-dashboard-390.png") });
  } finally {
    await context.close();
  }
});
