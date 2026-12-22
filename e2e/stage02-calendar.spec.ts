import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

import { AUTH_FILE } from "./support/auth";
import { bookingDate, createClient, createSpecialist, selectByText } from "./support/fixtures";

test.use({ storageState: undefined });

const RUN_TIME = "14:00";

async function authedPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  return { context, page: await context.newPage() };
}

test("book, specialist conflict blocks with a working suggestion, then reschedule and cancel from the panel", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const date = bookingDate();
  try {
    const specialist = await createSpecialist(page, "أ");
    const clientA = await createClient(page, "أ");
    const clientB = await createClient(page, "ب");

    await page.goto(`/calendar?view=week&date=${date}`);
    await page.getByRole("link", { name: "موعد جديد" }).first().click();
    await expect(page.getByRole("dialog", { name: "موعد جديد" })).toBeVisible();
    await selectByText(page, "#appt-client", clientA);
    await selectByText(page, "#appt-specialist", specialist);
    await selectByText(page, "#appt-service", "جلسة تعديل سلوك");
    await page.locator("#appt-date").fill(date);
    await page.locator("#appt-time").fill(RUN_TIME);
    await page.getByRole("button", { name: "حفظ الموعد" }).click();
    await expect(page.getByRole("dialog", { name: "موعد جديد" })).toHaveCount(0);
    await expect(page.locator("a", { hasText: clientA }).first()).toBeVisible();

    // Overlapping booking for the same specialist is blocked with suggestions.
    await page.getByRole("link", { name: "موعد جديد" }).first().click();
    await selectByText(page, "#appt-client", clientB);
    await selectByText(page, "#appt-specialist", specialist);
    await selectByText(page, "#appt-service", "جلسة تعديل سلوك");
    await page.locator("#appt-date").fill(date);
    await page.locator("#appt-time").fill(RUN_TIME);
    await expect(page.getByText("تعارض مع موعد آخر")).toBeVisible();
    await expect(page.getByRole("button", { name: "حفظ الموعد" })).toBeDisabled();
    await page.getByRole("button", { name: /اقتراح:/ }).first().click();
    await expect(page.getByText("تعارض مع موعد آخر")).toHaveCount(0);
    await page.getByRole("button", { name: "حفظ الموعد" }).click();
    await expect(page.getByRole("dialog", { name: "موعد جديد" })).toHaveCount(0);
    await expect(page.locator("a", { hasText: clientB }).first()).toBeVisible();

    // Panel → reschedule the first appointment to 15:00, then cancel it.
    await page.locator("a", { hasText: clientA }).first().click();
    await expect(page.getByRole("dialog", { name: "تفاصيل الموعد" })).toBeVisible();
    await page.getByRole("link", { name: "تأجيل" }).click();
    await expect(page.getByRole("dialog", { name: "تأجيل الموعد" })).toBeVisible();
    await page.locator("#appt-time").fill("10:00");
    await page.getByRole("button", { name: "حفظ", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "تأجيل الموعد" })).toHaveCount(0);
    await page.locator("a", { hasText: clientA }).first().click();
    await expect(
      page.getByRole("dialog", { name: "تفاصيل الموعد" }).getByText("10:00", { exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: "إلغاء الموعد" }).click();
    await page.getByRole("button", { name: "إلغاء الموعد" }).last().click();
    await page.waitForURL(/\/calendar\?/);
    await page.locator("a", { hasText: clientA }).first().click();
    await expect(
      page.getByRole("dialog", { name: "تفاصيل الموعد" }).getByText("ملغي", { exact: true }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test("client overlap warns but still allows saving", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const date = bookingDate(9);
  try {
    const specialistA = await createSpecialist(page, "ج");
    const specialistB = await createSpecialist(page, "د");
    const client = await createClient(page, "ج");

    await page.goto(`/calendar?view=week&date=${date}`);
    await page.getByRole("link", { name: "موعد جديد" }).first().click();
    await selectByText(page, "#appt-client", client);
    await selectByText(page, "#appt-specialist", specialistA);
    await selectByText(page, "#appt-service", "جلسة تعديل سلوك");
    await page.locator("#appt-date").fill(date);
    await page.locator("#appt-time").fill(RUN_TIME);
    await page.getByRole("button", { name: "حفظ الموعد" }).click();
    await expect(page.getByRole("dialog", { name: "موعد جديد" })).toHaveCount(0);

    // Same client, different specialist, same slot: amber warning, save allowed.
    await page.getByRole("link", { name: "موعد جديد" }).first().click();
    await selectByText(page, "#appt-client", client);
    await selectByText(page, "#appt-specialist", specialistB);
    await selectByText(page, "#appt-service", "جلسة تعديل سلوك");
    await page.locator("#appt-date").fill(date);
    await page.locator("#appt-time").fill(RUN_TIME);
    await expect(page.getByText("العميل لديه موعد آخر متداخل")).toBeVisible();
    await expect(page.getByRole("button", { name: "حفظ الموعد" })).toBeEnabled();
    await page.getByRole("button", { name: "حفظ الموعد" }).click();
    await expect(page.getByText("يتعارض الموعد مع موعد آخر لنفس العميل")).toBeVisible();
  } finally {
    await context.close();
  }
});

test("weekly recurrence creates appointments in three consecutive weeks", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const date = bookingDate(16);
  try {
    const specialist = await createSpecialist(page, "هـ");
    const client = await createClient(page, "هـ");

    await page.goto(`/calendar?view=week&date=${date}`);
    await page.getByRole("link", { name: "موعد جديد" }).first().click();
    await selectByText(page, "#appt-client", client);
    await selectByText(page, "#appt-specialist", specialist);
    await selectByText(page, "#appt-service", "جلسة تعديل سلوك");
    await page.locator("#appt-date").fill(date);
    await page.locator("#appt-time").fill(RUN_TIME);
    await page.getByRole("switch", { name: "تكرار أسبوعي" }).click();
    await page.locator("#appt-weeks").fill("3");
    await page.getByRole("button", { name: /حفظ 3 مواعيد/ }).click();
    await expect(page.getByRole("dialog", { name: "موعد جديد" })).toHaveCount(0);

    for (const offset of [0, 7, 14]) {
      const d = new Date(`${date}T12:00:00`);
      d.setDate(d.getDate() + offset);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      await page.goto(`/calendar?view=week&date=${yyyy}-${mm}-${dd}`);
      await expect(page.locator("a", { hasText: client }).first()).toBeVisible();
    }
  } finally {
    await context.close();
  }
});
