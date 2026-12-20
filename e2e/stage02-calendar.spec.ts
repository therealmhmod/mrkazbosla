import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

import { AUTH_FILE } from "./support/auth";

test.use({ storageState: undefined });

const stamp = String(Date.now()).slice(-6);
const RUN_TIME = "14:00";

function bookingDate(offsetDays = 2): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  while (d.getDay() === 5) d.setDate(d.getDate() + 1); // skip Friday (day off)
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

async function authedPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  return { context, page: await context.newPage() };
}

async function selectByText(page: Page, selector: string, text: string) {
  const value = await page.locator(selector).evaluate((el, wanted) => {
    const select = el as unknown as HTMLSelectElement;
    const option = Array.from(select.options).find((o) => o.textContent?.includes(wanted));
    return option?.value ?? "";
  }, text);
  if (!value) throw new Error(`option not found for ${selector}: ${text}`);
  await page.locator(selector).selectOption(value);
}

/** Fresh specialist per test (unique name) so reruns never collide with old bookings. */
async function createSpecialist(page: Page, label: string): Promise<string> {
  const name = `أخصائي تقويم ${label} ${stamp}`;
  await page.goto("/specialists");
  await page.getByRole("button", { name: "أخصائي جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "إضافة أخصائي" });
  await dialog.locator('input[name="name"]').fill(name);
  await dialog.locator('input[name="specialty"]').fill("تعديل سلوك");
  await dialog.locator('input[name="phone"]').fill("01012345678");
  await dialog.getByRole("button", { name: "حفظ" }).click();
  await page.waitForURL(/\/specialists\/[0-9a-f-]+$/);

  await page.getByRole("link", { name: "الخدمات والأسعار" }).click();
  const row = page.locator("tr", { hasText: "جلسة تعديل سلوك" }).first();
  const available = row.getByRole("switch", { name: /متاحة:/ });
  if ((await available.getAttribute("aria-checked")) !== "true") await available.click();
  await row.getByLabel(/حصة الأخصائي:/).fill("100");
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(page.getByRole("status")).toContainText("تم حفظ البيانات بنجاح");

  await page.getByRole("link", { name: "مواعيد العمل" }).click();
  for (const day of ["السبت", "الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس"]) {
    const toggle = page.getByRole("switch", { name: day, exact: true });
    if ((await toggle.getAttribute("aria-checked")) !== "true") await toggle.click();
  }
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(page.getByRole("status")).toContainText("تم حفظ البيانات بنجاح");
  return name;
}

async function createClient(page: Page, label: string): Promise<string> {
  const name = `عميل تقويم ${label} ${stamp}`;
  const phone = `010${String(10000000 + (Number(stamp) % 89999999)).slice(0, 8)}`;
  await page.goto("/clients/new");
  await page.locator("#client-fullName").fill(name);
  await page.locator("#client-phone").fill(phone);
  await page.getByRole("button", { name: "حفظ العميل" }).click();
  await page.waitForURL("**/clients");
  return name;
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
