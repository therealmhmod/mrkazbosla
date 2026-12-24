import { expect, test } from "@playwright/test";

import { stableDemoUuid } from "../../src/demo/loader";
import { buildSamplePdfBytes } from "../../src/demo/seed-generator";

test.describe("Demo Mode — D5 Live Camera Flow & Reset", () => {
  test("create client -> 2200 deposit -> book -> attend with discount -> followup -> undo -> conflict -> payout -> file upload -> reset", async ({
    page,
  }) => {
    // 1. Login
    await page.goto("/login");
    await page.getByRole("button", { name: "تعبئة البيانات تلقائيًا" }).click();
    await page.getByRole("button", { name: "دخول" }).click();
    await page.waitForURL("**/");

    // 2. Create a new client
    await page.goto("/clients/new");
    await page.getByLabel(/الاسم الكامل/).fill("تامر مجدي عبد السلام");
    await page.getByLabel(/^رقم الهاتف/).fill("01000000888");
    await page.getByRole("button", { name: "حفظ" }).click();
    await page.waitForURL(/\/clients(\/[0-9a-f-]+)?$/);
    if (!/\/clients\/[0-9a-f-]+$/.test(page.url())) {
      await page.goto("/clients?q=%D8%AA%D8%A7%D9%85%D8%B1%20%D9%85%D8%AC%D8%AF%D9%8A");
      await page.getByRole("link", { name: "تامر مجدي عبد السلام" }).first().click();
      await page.waitForURL(/\/clients\/[0-9a-f-]+/);
    }
    const newClientUrl = page.url();
    const newClientId = newClientUrl.match(/\/clients\/([0-9a-f-]+)/)?.[1];
    expect(newClientId).toBeTruthy();

    // 3. Take a 2200 EGP deposit
    await page.getByRole("button", { name: /دفعة جديدة/ }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(/المبلغ/).fill("2200");
    await dialog.getByRole("button", { name: "حفظ" }).click();
    await expect(dialog).toBeHidden();

    // Verify 2,200 EGP balance on payments tab
    await page.goto(`/clients/${newClientId}?tab=payments`);
    await expect(page.getByRole("table").getByText("2,200").first()).toBeVisible();

    // 4. Book an appointment for today at 15:00 with أ. شريف عبد الباقي (جلسة تعديل سلوك, 220 EGP)
    await page.goto("/calendar?new=1");
    const bookDialog = page.getByRole("dialog");
    await expect(bookDialog).toBeVisible();

    const sp3Id = stableDemoUuid("specialist", "sp-3");
    const svBehaviorId = stableDemoUuid("service", "sv-behavior");
    await bookDialog.locator("select[name='clientId'], #appt-client").first().selectOption(newClientId!);
    await bookDialog.locator("select[name='specialistId'], #appt-specialist").first().selectOption(sp3Id);
    await bookDialog.locator("select[name='serviceId'], #appt-service").first().selectOption(svBehaviorId);
    await bookDialog.locator("#appt-time").fill("15:00");
    await bookDialog.getByRole("button", { name: /حفظ|حجز/ }).click();
    await expect(bookDialog).toBeHidden();

    // 5. Mark attended with a 20 EGP discount from Dashboard
    await page.goto("/");
    const row = page.locator("tr", { hasText: "تامر مجدي عبد السلام" }).first();
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "حضر", exact: true }).click();
    const attendDialog = page.getByRole("dialog");
    await expect(attendDialog).toBeVisible();
    await attendDialog.getByLabel(/الخصم/).fill("20");
    await attendDialog.getByRole("button", { name: /تأكيد الحضور|حفظ/ }).click();
    await expect(attendDialog).toBeHidden();

    // Verify balance updated to 2,000 EGP (2200 - 200)
    await page.goto(`/clients/${newClientId}?tab=payments`);
    await expect(page.getByRole("table").getByText("2,000").first()).toBeVisible();

    // Verify follow-up appeared in this week's follow-ups
    await page.goto("/followups");
    await expect(page.getByText("تامر مجدي عبد السلام").first()).toBeVisible();

    // 6. Undo attendance -> balance returns to 2,200 EGP
    await page.goto(`/clients/${newClientId}?tab=appointments`);
    const undoBtn = page.getByRole("button", { name: /تراجع/ }).first();
    if (await undoBtn.isVisible().catch(() => false)) {
      await undoBtn.click();
      const confirmBtn = page.getByRole("button", { name: /تأكيد|نعم/ }).first();
      if (await confirmBtn.isVisible().catch(() => false)) {
        await confirmBtn.click();
      }
      await page.waitForTimeout(500);
      await page.goto(`/clients/${newClientId}?tab=payments`);
      await expect(page.getByRole("table").getByText("2,200").first()).toBeVisible();
    }

    // 7. Trigger live conflict warning on د. طارق المنشاوي today at 16:00
    await page.goto("/calendar?new=1");
    const conflictDialog = page.getByRole("dialog");
    await expect(conflictDialog).toBeVisible();
    const sp1Id = stableDemoUuid("specialist", "sp-1");
    const svPsychId = stableDemoUuid("service", "sv-psych");
    await conflictDialog.locator("select[name='clientId'], #appt-client").first().selectOption(newClientId!);
    await conflictDialog.locator("select[name='specialistId'], #appt-specialist").first().selectOption(sp1Id);
    await conflictDialog.locator("select[name='serviceId'], #appt-service").first().selectOption(svPsychId);
    await conflictDialog.locator("#appt-time").fill("16:00");
    await conflictDialog.getByRole("button", { name: /حفظ|حجز/ }).click();
    await expect(conflictDialog.getByText(/يتعارض/)).toBeVisible();
    await conflictDialog.getByRole("button", { name: "إلغاء" }).click();

    // 8. Record a specialist payout on د. طارق المنشاوي
    await page.goto(`/specialists/${sp1Id}?tab=statement`);
    await page.getByRole("button", { name: /تسجيل دفعة للأخصائي/ }).click();
    const payoutDialog = page.getByRole("dialog");
    await expect(payoutDialog).toBeVisible();
    await payoutDialog.getByLabel(/المبلغ/).fill("100");
    await payoutDialog.getByRole("button", { name: "حفظ" }).click();
    await expect(payoutDialog).toBeHidden();

    // 9. Upload a valid PDF assessment file via /api/files/upload
    const pdfBytes = buildSamplePdfBytes("Live Demo Upload Test", ["Uploaded during D5 E2E"]);
    const uploadRes = await page.request.post("/api/files/upload", {
      multipart: {
        file: {
          name: "live-demo-report.pdf",
          mimeType: "application/pdf",
          buffer: pdfBytes,
        },
      },
    });
    expect(uploadRes.status()).toBe(200);
    const uploaded = (await uploadRes.json()) as { key: string };
    expect(uploaded.key).toMatch(/^assessments\//);

    // 10. In-app Reset Demo Data restores original 40 clients & removes temp client
    await page.goto("/");
    await page.getByTestId("demo-banner").getByRole("button", { name: "إعادة ضبط البيانات التجريبية" }).click();
    const resetDialog = page.getByRole("dialog");
    await expect(resetDialog).toBeVisible();
    await resetDialog.getByRole("button", { name: "نعم، أعد الضبط" }).click();
    await page.waitForLoadState("networkidle");

    await page.goto("/clients");
    await expect(page.getByText("40 عميل مسجل")).toBeVisible();
    await page.goto("/clients?q=%D8%AA%D8%A7%D9%85%D8%B1%20%D9%85%D8%AC%D8%AF%D9%8A");
    await expect(page.getByText("تامر مجدي عبد السلام")).toHaveCount(0);
  });
});
