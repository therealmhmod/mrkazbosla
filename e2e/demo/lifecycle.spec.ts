import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function loginDemo(page: Page) {
  await page.goto("/login");
  await page.locator("#email").fill("demo@bousla.demo");
  await page.locator("#password").fill("demo1234");
  await page.getByRole("button", { name: /دخول|تسجيل الدخول/i }).click();
  await expect(page).toHaveURL(/\/$/);
}

test.describe("Archive / Trash / Restore / Purge / Anonymize / Void E2E", () => {
  test.afterAll(async ({ request }) => {
    // Restore clean demo state after destructive E2E steps
    await request.post("/api/demo/reset").catch(() => {});
  });

  test("full lifecycle flows, voided payment badge, axe check, and RTL screenshots", async ({ page }) => {
    await loginDemo(page);

    // 1. Clients segmented tabs + Archived & Trash views
    await page.goto("/clients");
    await expect(page.getByTestId("lifecycle-tab-active")).toBeVisible();
    await expect(page.getByTestId("lifecycle-tab-archived")).toContainText("3");
    await expect(page.getByTestId("lifecycle-tab-trash")).toContainText("2");

    // 2. Archived tab shows archived star client with badge
    await page.getByTestId("lifecycle-tab-archived").click();
    await expect(page).toHaveURL(/view=archived/);
    await expect(page.getByText("حسام الدين إبراهيم (مؤرشف برصيد)")).toBeVisible();

    // Axe accessibility check on Archived view
    const axeArchived = await new AxeBuilder({ page }).analyze();
    const seriousArchived = axeArchived.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(seriousArchived).toEqual([]);

    // Capture 1920x1080 screenshot of Archived view
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.screenshot({ path: "e2e/screenshots/lifecycle-clients-archived-1920.png" });

    // Open archived client profile -> banner visible, no "موعد جديد" button
    await page.getByRole("link", { name: /حسام الدين إبراهيم/ }).first().click();
    await expect(page.getByText("هذا العميل مؤرشف")).toBeVisible();
    await expect(page.getByRole("link", { name: "موعد جديد" })).toHaveCount(0);

    // 3. Archive an active client and undo via toast
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/clients");
    const firstArchiveBtn = page.getByRole("button", { name: /^أرشفة:/ }).first();
    await firstArchiveBtn.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "أرشفة" }).click();
    await expect(page.getByTestId("bousla-toast-undo")).toBeVisible();
    await page.getByTestId("bousla-toast-undo").click();
    await expect(page.getByTestId("bousla-toast")).toContainText("تمت الاستعادة");

    // 4. Trash view: purge client without history, then anonymize client with history
    await page.goto("/clients?view=trash");
    await expect(page.getByText("حساب مكرر بدون سجل")).toBeVisible();
    await expect(page.getByText("محمود جلال (محذوف بسجل)")).toBeVisible();

    // Axe check on Trash view
    const axeTrash = await new AxeBuilder({ page }).analyze();
    const seriousTrash = axeTrash.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(seriousTrash).toEqual([]);

    // Mobile 390px screenshot of Trash view
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "e2e/screenshots/lifecycle-clients-trash-390.png" });
    await page.setViewportSize({ width: 1280, height: 800 });

    // Purge client without history
    await page.getByRole("button", { name: /حذف نهائي: حساب مكرر بدون سجل/ }).click();
    await page.getByTestId("lifecycle-typed-confirm").fill("حذف نهائي");
    await page.getByRole("dialog").getByRole("button", { name: "حذف نهائي" }).click();
    await expect(page.getByText("حساب مكرر بدون سجل")).toHaveCount(0);

    // Anonymize client WITH history
    await page.getByRole("button", { name: /حذف نهائي: محمود جلال/ }).click();
    await page.getByTestId("lifecycle-typed-confirm").fill("حذف نهائي");
    await page.getByRole("dialog").getByRole("button", { name: "مسح البيانات الشخصية" }).click();
    await expect(page.getByText("محمود جلال (محذوف بسجل)")).toHaveCount(0);

    // Confirm search no longer finds the anonymized client
    await page.goto("/clients?q=محمود+جلال&includeArchived=1");
    await expect(page.getByText("محمود جلال (محذوف بسجل)")).toHaveCount(0);

    // 5. Specialists archived view + accessible statement
    await page.goto("/specialists?view=archived");
    await expect(page.getByText("د. هاني عبد المجيد")).toBeVisible();
    await page.getByRole("link", { name: /د\. هاني عبد المجيد/ }).first().click();
    await expect(page.getByText("هذا الأخصائي مؤرشف")).toBeVisible();
    await page.getByRole("link", { name: "كشف الحساب" }).click();
    await expect(page).toHaveURL(/tab=statement/);

    // 6. Services archived & trash views
    await page.goto("/services?view=archived");
    await expect(page.getByText("تقييم صعوبات تعلم (إصدار سابق)")).toBeVisible();
    await page.goto("/services?view=trash");
    await expect(page.getByText("ورشة جماعية تجريبية ملغاة")).toBeVisible();

    // 7. Voided payment badge visible on Star Client B Payments tab
    await page.goto("/clients?q=سلمى+وائل");
    await page.getByRole("link", { name: /سلمى وائل/ }).first().click();
    await page.getByRole("link", { name: "المدفوعات" }).click();
    await expect(page.getByText("ملغاة").first()).toBeVisible();
  });
});
