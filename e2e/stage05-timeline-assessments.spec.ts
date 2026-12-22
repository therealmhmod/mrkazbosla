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

async function openPanelAndAttend(page: Page, clientName: string, timeLabel?: string) {
  const block = page
    .locator("a", { hasText: clientName })
    .filter(timeLabel ? { hasText: timeLabel } : {});
  await block
    .first()
    .evaluate((el) => (el as HTMLAnchorElement).click());
  await expect(page.getByRole("dialog", { name: "تفاصيل الموعد" })).toBeVisible();
  await page.getByRole("button", { name: "حضر", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "تسجيل الحضور" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("two specialists render two timeline branches; ending care shows in the profile", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const date = bookingDate(0);
  try {
    const specialistA = await createSpecialist(page, "س1");
    const specialistB = await createSpecialist(page, "س2");
    const client = await createClient(page, "س");
    const clientId = await clientIdFromList(page, client);

    await bookAppointment(page, { date, time: "10:00", client, specialist: specialistA });
    await page.goto(`/calendar?view=week&date=${date}`);
    const dialogA = await openPanelAndAttend(page, client, "10:00");
    await dialogA.getByRole("button", { name: "تأكيد الحضور" }).click();
    await expect(dialogA).toHaveCount(0);

    await bookAppointment(page, { date, time: "14:00", client, specialist: specialistB });
    await page.goto(`/calendar?view=week&date=${date}`);
    const dialogB = await openPanelAndAttend(page, client, "14:00");
    await dialogB.getByRole("button", { name: "تأكيد الحضور" }).click();
    await expect(dialogB).toHaveCount(0);

    await page.goto(`/clients/${clientId}`);
    await expect(page.locator("p", { hasText: specialistA }).first()).toBeVisible();
    await expect(page.locator("p", { hasText: specialistB }).first()).toBeVisible();

    // End care with specialist A from the overview card.
    const card = page
      .locator("div.rounded-xl.border", { hasText: specialistA })
      .filter({ has: page.getByRole("button", { name: "إنهاء الرعاية" }) })
      .first();
    await card.getByRole("button", { name: "إنهاء الرعاية" }).click();
    await page
      .getByRole("dialog", { name: "إنهاء الرعاية مع هذا الأخصائي؟" })
      .getByRole("button", { name: "إنهاء الرعاية", exact: true })
      .click();
    await expect(page.getByText("انتهى").first()).toBeVisible();

    // Timeline: default swimlanes + map show both branches; list shows both specialists' sessions.
    await page.goto(`/clients/${clientId}?tab=timeline`);
    await expect(page.getByTestId("timeline-swimlanes")).toBeVisible();
    await expect(page.getByTestId("timeline-swimlanes").getByText(specialistA).first()).toBeVisible();
    await expect(page.getByTestId("timeline-swimlanes").getByText(specialistB).first()).toBeVisible();

    await page.goto(`/clients/${clientId}?tab=timeline&view=map`);
    await expect(page.locator(".react-flow")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".react-flow p", { hasText: specialistA }).first()).toBeVisible();
    await expect(page.locator(".react-flow p", { hasText: specialistB }).first()).toBeVisible();

    await page.goto(`/clients/${clientId}?tab=timeline&view=list`);
    await expect(page.getByTestId("timeline-list")).toBeVisible();
    await expect(page.locator("span", { hasText: specialistA }).first()).toBeVisible();
    await expect(page.locator("span", { hasText: specialistB }).first()).toBeVisible();
  } finally {
    await context.close();
  }
});

test("assessment attendance attaches a report file served only to staff", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const date = bookingDate(1);
  try {
    const specialist = await createSpecialist(page, "ص");
    // Offer the IQ assessment service to this fresh specialist.
    await page.getByRole("link", { name: "الخدمات والأسعار" }).click();
    const iqRow = page.locator("tr", { hasText: "اختبار ذكاء" }).first();
    const iqSwitch = iqRow.getByRole("switch", { name: /متاحة:/ });
    if ((await iqSwitch.getAttribute("aria-checked")) !== "true") await iqSwitch.click();
    await iqRow.getByLabel(/حصة الأخصائي:/).fill("300");
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByRole("status")).toContainText("تم حفظ البيانات بنجاح");

    const client = await createClient(page, "ص");
    const clientId = await clientIdFromList(page, client);
    await bookAppointment(page, { date, time: "14:00", client, specialist, service: "اختبار ذكاء" });
    await page.goto(`/calendar?view=week&date=${date}`);
    const dialog = await openPanelAndAttend(page, client);
    await expect(dialog.getByText("خدمة اختبار / تقييم")).toBeVisible();
    await dialog.locator("#att-assess-summary").fill("نسبة الذكاء الكلية ضمن المتوسط في الاختبار التجريبي.");
    await dialog.locator("#att-assess-file").setInputFiles({
      name: "iq-report.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 fake assessment report bytes"),
    });
    await dialog.getByRole("button", { name: "تأكيد الحضور" }).click();
    await expect(dialog).toHaveCount(0);

    await page.goto(`/clients/${clientId}?tab=tests`);
    await expect(page.getByText("ضمن المتوسط")).toBeVisible();
    const fileLink = page.locator('a[href^="/api/files/"]');
    await expect(fileLink).toBeVisible();
    const href = await fileLink.getAttribute("href");
    const res = await page.request.get(href ?? "");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/pdf");
  } finally {
    await context.close();
  }
});
