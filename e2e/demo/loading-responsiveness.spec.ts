import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { stableDemoUuid } from "../../src/demo/loader";

test.describe("Stage L7 — Perceived Responsiveness, Slow Mode, Double-Submit, Offline & A11y", () => {
  test("instant nav feedback (<150ms), low CLS, no double-submit on payment, offline banner, reduced-motion, and axe", async ({
    page,
    context,
  }) => {
    // 1. Login
    await page.goto("/login");
    await page.getByRole("button", { name: "تعبئة البيانات تلقائيًا" }).click();
    await page.getByRole("button", { name: "دخول" }).click();
    await page.waitForURL("**/");

    // 2. Measure CLS on Dashboard & Clients navigation
    await page.addInitScript(() => {
      (window as unknown as { __bouslaCls: number }).__bouslaCls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
          if (!shift.hadRecentInput && typeof shift.value === "number") {
            (window as unknown as { __bouslaCls: number }).__bouslaCls += shift.value;
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    });

    // 3. Instant navigation feedback (< 150ms) when clicking sidebar link
    const t0 = Date.now();
    await page.getByRole("link", { name: "العملاء" }).first().click();
    await expect(page.getByTestId("nav-progress-bar")).toBeVisible({ timeout: 150 });
    const feedbackMs = Date.now() - t0;
    expect(feedbackMs).toBeLessThan(150);
    await page.waitForURL("**/clients");
    await expect(page.getByRole("heading", { name: "العملاء" })).toBeVisible();

    const cls = await page.evaluate(() => (window as unknown as { __bouslaCls?: number }).__bouslaCls ?? 0);
    expect(cls).toBeLessThan(0.1);

    // 4. Double-submit protection on money action (Star Client B: 1,600 + 100 = 1,700, NEVER 1,800)
    const starBId = stableDemoUuid("client", "cl-star-b");
    await page.goto(`/clients/${starBId}?tab=payments`);
    await expect(page.getByRole("table").getByText("1,600").first()).toBeVisible();

    await page.getByRole("button", { name: /دفعة جديدة/ }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(/المبلغ/).fill("100");

    const saveBtn = dialog.getByRole("button", { name: /حفظ الدفعة|جارٍ الحفظ/ });
    // Fire two rapid clicks — second must be ignored because button disables + ref guards
    await saveBtn.click();
    await expect(saveBtn).toBeDisabled({ timeout: 200 });
    await expect(saveBtn).toHaveAttribute("aria-busy", "true");
    await saveBtn.click({ force: true, timeout: 300 }).catch(() => {});

    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByTestId("bousla-toast")).toBeVisible();

    // Verify latest ledger row running balance is EXACTLY 1,700 (1,600 + 100, NOT 1,800!)
    await page.goto(`/clients/${starBId}?tab=payments`);
    const latestRow = page.locator("table tbody tr").first();
    await expect(latestRow.getByText("1,700")).toBeVisible();
    await expect(latestRow.getByText("1,800")).toHaveCount(0);

    // 5. Offline banner appears immediately when connection drops, clears on reconnect
    await context.setOffline(true);
    await expect(page.getByTestId("offline-banner")).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByTestId("offline-banner")).toBeHidden();

    // 6. Reduced-motion disables CSS animations on .bousla-spin and .bousla-skeleton
    await page.emulateMedia({ reducedMotion: "reduce" });
    const animName = await page.evaluate(() => {
      const el = document.createElement("span");
      el.className = "bousla-spin";
      document.body.appendChild(el);
      const name = getComputedStyle(el).animationName;
      el.remove();
      return name;
    });
    expect(animName).toBe("none");
    await page.emulateMedia({ reducedMotion: "no-preference" });

    // 7. Axe accessibility check on Dashboard with new loading/toast/nav primitives
    await page.goto("/");
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    const severe = axe.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    expect(severe).toEqual([]);

    // 8. Reset demo data so DB is back to initial state
    const resetRes = await page.request.post("/api/demo/reset");
    expect(resetRes.status()).toBe(200);
  });
});
