import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { AUTH_FILE } from "./support/auth";

test.use({ storageState: undefined });

const stamp = String(Date.now()).slice(-6);

async function authedPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: AUTH_FILE });
  const page = await context.newPage();
  return { context, page };
}

test("services: create, edit price, deactivate, then archive", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const name = `خدمة اختبارية ${stamp}`;
  try {
    await page.goto("/services");
    await page.getByRole("button", { name: "خدمة جديدة" }).click();
    const dialog = page.getByRole("dialog", { name: "إضافة خدمة" });
    await dialog.locator('input[name="name"]').fill(name);
    await dialog.locator('input[name="price"]').fill("321");
    await dialog.getByRole("button", { name: "حفظ" }).click();
    await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();

    const row = page.locator("tr", { hasText: name });
    await row.getByRole("button", { name: "تعديل" }).click();
    const editDialog = page.getByRole("dialog", { name: "تعديل خدمة" });
    await editDialog.locator('input[name="price"]').fill("654");
    await editDialog.getByRole("button", { name: "حفظ" }).click();
    await expect(row.getByText("654 ج.م")).toBeVisible();

    mkdirSync(resolve(process.cwd(), "e2e/screenshots"), { recursive: true });
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage01-services.png") });

    await row.getByRole("button", { name: /أرشفة/ }).click();
    await page
      .getByRole("dialog", { name: "أرشفة الخدمة؟" })
      .getByRole("button", { name: "أرشفة", exact: true })
      .click();
    await expect(page.getByRole("cell", { name, exact: true })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("specialists: create, set a fixed share in the matrix, save working hours", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const name = `أخصائي تجريبي ${stamp}`;
  try {
    await page.goto("/specialists");
    await page.getByRole("button", { name: "أخصائي جديد" }).click();
    const dialog = page.getByRole("dialog", { name: "إضافة أخصائي" });
    await dialog.locator('input[name="name"]').fill(name);
    await dialog.locator('input[name="specialty"]').fill("تعديل سلوك");
    await dialog.locator('input[name="phone"]').fill("01012345678");
    await dialog.getByRole("button", { name: "حفظ" }).click();
    await page.waitForURL(/\/specialists\/[0-9a-f-]+$/);
    await expect(page.getByRole("heading", { name })).toBeVisible();

    await page.getByRole("link", { name: "الخدمات والأسعار" }).click();
    const shareInput = page.getByLabel(/حصة الأخصائي:/).first();
    const availableSwitch = page.getByLabel(/متاحة:/).first();
    await availableSwitch.click();
    await shareInput.fill("111");
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByRole("status")).toContainText("تم حفظ البيانات بنجاح");

    await page.getByRole("link", { name: "مواعيد العمل" }).click();
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(page.getByRole("status")).toContainText("تم حفظ البيانات بنجاح");

    mkdirSync(resolve(process.cwd(), "e2e/screenshots"), { recursive: true });
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage01-specialist-hours.png") });
  } finally {
    await context.close();
  }
});

test("clients: validation, child with guardian, search, edit, archive then 404 on edit", async ({ browser }) => {
  const { context, page } = await authedPage(browser);
  const name = `عميل تجريبي ${stamp}`;
  try {
    await page.goto("/clients/new");
    await page.locator("#client-fullName").fill(name);
    await page.locator("#client-dateOfBirth").fill("2018-01-15");
    await expect(page.locator("#client-guardianName")).toBeVisible();
    await page.locator("#client-phone").fill("123");
    await page.locator("#client-guardianName").fill("ولي تجريبي");
    await page.locator("#client-guardianPhone").fill("01098765432");
    await page.getByRole("button", { name: "حفظ العميل" }).click();
    await expect(page.getByText("رقم الهاتف يجب أن يتكون من 11 رقمًا")).toBeVisible();

    await page.locator("#client-phone").fill("01012340001");
    await page.locator("#client-caseSummary").fill("حالة تجريبية للاختبار الآلي.");
    await page.getByRole("button", { name: "حفظ العميل" }).click();
    await page.waitForURL("**/clients");
    await expect(page.locator("td", { hasText: name }).first()).toBeVisible();

    await page.getByLabel("بحث بالاسم أو الهاتف").fill(name);
    await page.getByRole("button", { name: "بحث" }).click();
    await expect(page.locator("td", { hasText: name }).first()).toBeVisible();

    await page.getByRole("link", { name: new RegExp(name) }).first().click();
    await page.waitForURL(/\/clients\/[0-9a-f-]+$/);
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await page.getByRole("link", { name: "تعديل" }).click();
    await page.waitForURL(/\/clients\/[0-9a-f-]+\/edit$/);
    const editUrl = page.url();
    await expect(page.locator("#client-fullName")).toHaveValue(name);

    await page.getByRole("button", { name: "أرشفة العميل" }).click();
    await page
      .getByRole("dialog", { name: "أرشفة العميل؟" })
      .getByRole("button", { name: "أرشفة العميل", exact: true })
      .click();
    await page.waitForURL("**/clients");
    await expect(page.locator("td", { hasText: name })).toHaveCount(0);

    await page.goto(editUrl);
    await expect(page.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
  } finally {
    await context.close();
  }
});
