import { expect, type Page } from "@playwright/test";

const stamp = String(Date.now()).slice(-6);

export function bookingDate(offsetDays = 2): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  while (d.getDay() === 5) d.setDate(d.getDate() + 1); // skip Friday (day off)
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export async function selectByText(page: Page, selector: string, text: string) {
  const value = await page.locator(selector).evaluate((el, wanted) => {
    const select = el as unknown as HTMLSelectElement;
    const option = Array.from(select.options).find((o) => o.textContent?.includes(wanted));
    return option?.value ?? "";
  }, text);
  if (!value) throw new Error(`option not found for ${selector}: ${text}`);
  await page.locator(selector).selectOption(value);
}

/**
 * Fresh specialist per test (unique name, تعديل سلوك share 100, Sat–Thu hours)
 * so reruns on the shared test branch never collide with earlier bookings.
 */
export async function createSpecialist(page: Page, label: string): Promise<string> {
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

export async function createClient(page: Page, label: string): Promise<string> {
  const name = `عميل تقويم ${label} ${stamp}`;
  const phone = `010${String(10000000 + (Number(stamp) % 89999999)).slice(0, 8)}`;
  await page.goto("/clients/new");
  await page.locator("#client-fullName").fill(name);
  await page.locator("#client-phone").fill(phone);
  await page.getByRole("button", { name: "حفظ العميل" }).click();
  await page.waitForURL("**/clients");
  return name;
}

/** Resolve a client's profile id from the list row link. */
export async function clientIdFromList(page: Page, name: string): Promise<string> {
  await page.goto(`/clients?q=${encodeURIComponent(name)}`);
  const href = await page
    .locator("a[href^='/clients/']")
    .filter({ hasText: name })
    .first()
    .getAttribute("href");
  const id = href?.split("/")[2];
  if (!id) throw new Error(`client id not found for ${name} (href=${href})`);
  return id;
}

export async function bookAppointment(
  page: Page,
  opts: { date: string; time: string; client: string; specialist: string; service?: string },
): Promise<void> {
  await page.goto(`/calendar?view=week&date=${opts.date}`);
  await page.getByRole("link", { name: "موعد جديد" }).first().click();
  await expect(page.getByRole("dialog", { name: "موعد جديد" })).toBeVisible();
  await selectByText(page, "#appt-client", opts.client);
  await selectByText(page, "#appt-specialist", opts.specialist);
  await selectByText(page, "#appt-service", opts.service ?? "جلسة تعديل سلوك");
  await page.locator("#appt-date").fill(opts.date);
  await page.locator("#appt-time").fill(opts.time);
  await page.getByRole("button", { name: "حفظ الموعد" }).click();
  await expect(page.getByRole("dialog", { name: "موعد جديد" })).toHaveCount(0);
}
