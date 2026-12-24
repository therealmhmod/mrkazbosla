import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { stableDemoUuid } from "../../src/demo/loader";

const SHOTS_DIR = resolve(process.cwd(), "e2e/screenshots");
mkdirSync(SHOTS_DIR, { recursive: true });

/**
 * Helper: assert that an input inside an InputGroup and its endAddon sibling
 * never overlap in RTL (in RTL, endAddon is on the physical left, so
 * addon.right <= input.left + 1).
 */
async function assertNoAddonOverlap(
  page: import("@playwright/test").Page,
  inputSelector: string,
) {
  const box = await page.evaluate((sel) => {
    const input = document.querySelector<HTMLInputElement>(sel);
    if (!input) return null;
    const container = input.parentElement;
    if (!container) return null;
    const endAddon = container.lastElementChild as HTMLElement | null;
    if (!endAddon || endAddon === input) return null;
    const ir = input.getBoundingClientRect();
    const ar = endAddon.getBoundingClientRect();
    const cr = container.getBoundingClientRect();
    return {
      inputLeft: ir.left,
      inputRight: ir.right,
      inputWidth: ir.width,
      addonLeft: ar.left,
      addonRight: ar.right,
      containerLeft: cr.left,
      containerRight: cr.right,
    };
  }, inputSelector);

  expect(box, `Expected InputGroup around ${inputSelector}`).not.toBeNull();
  expect(box!.inputWidth).toBeGreaterThan(20);
  // In RTL flex container: endAddon is strictly to the physical left of the input
  expect(box!.addonRight).toBeLessThanOrEqual(box!.inputLeft + 1);
  // Both stay inside the bordered container
  expect(box!.addonLeft).toBeGreaterThanOrEqual(box!.containerLeft - 1);
  expect(box!.inputRight).toBeLessThanOrEqual(box!.containerRight + 1);
}

test.describe("Stage R3/R4 — RTL InputGroup Layout, Digit Normalization & A11y", () => {
  test("Settings delay field (1 + أيام) has zero overlap at 1920/1280/1024/390, normalizes Arabic-Indic digits, and passes axe", async ({
    page,
  }) => {
    // 1. Login page: password eye toggle inside InputGroup has zero overlap
    await page.goto("/login");
    await page.locator("#password").fill("demo1234");
    await assertNoAddonOverlap(page, "#password");
    await page.screenshot({ path: resolve(SHOTS_DIR, "rtl-login.png") });

    await page.getByRole("button", { name: "تعبئة البيانات تلقائيًا" }).click();
    await page.getByRole("button", { name: "دخول" }).click();
    await page.waitForURL("**/");

    // 2. Settings: follow-up delay ("1" + "أيام") across 1920, 1280, 1024, 390
    await page.goto("/settings");
    await expect(page.locator("#set-delay")).toHaveValue("1");

    for (const width of [1920, 1280, 1024, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(100);
      await assertNoAddonOverlap(page, "#set-delay");
      if (width === 1280 || width === 390) {
        await page.screenshot({ path: resolve(SHOTS_DIR, `rtl-settings-${width}.png`) });
      }
    }

    // Paste/type Arabic-Indic digits "١٤" -> normalizes to "14"
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator("#set-delay").fill("١٤");
    await expect(page.locator("#set-delay")).toHaveValue("14");
    await assertNoAddonOverlap(page, "#set-delay");

    // Axe WCAG 2A/2AA clean on /settings
    const axeSettings = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(
      axeSettings.violations.filter((v) => v.impact === "critical" || v.impact === "serious"),
    ).toEqual([]);

    // 3. Payment dialog: amount + "ج.م" + Arabic-Indic normalization
    const starBId = stableDemoUuid("client", "cl-star-b");
    await page.goto(`/clients/${starBId}?tab=payments`);
    await page.getByRole("button", { name: /دفعة جديدة/ }).first().click();
    const payDialog = page.getByRole("dialog");
    const payAmount = payDialog.locator("#pay-amount");
    await expect(payAmount).toBeVisible();
    await payAmount.fill("٢٥٠٠");
    await expect(payAmount).toHaveValue("2500");
    await assertNoAddonOverlap(page, "dialog[open] #pay-amount");
    await page.screenshot({ path: resolve(SHOTS_DIR, "rtl-payment-dialog.png") });
    await payDialog.getByRole("button", { name: "إلغاء" }).click();

    // 4. New client form: defaultDiscount + "ج.م" + long mixed Arabic/Latin name
    await page.goto("/clients/new");
    await page.locator("#client-fullName").fill("عبد الرحمن محمود الشاذلي (Abdelrahman El-Shazly)");
    await page.locator("#client-defaultDiscount").fill("50");
    await assertNoAddonOverlap(page, "#client-defaultDiscount");
    await page.screenshot({ path: resolve(SHOTS_DIR, "rtl-client-form.png") });

    // 5. Specialist services matrix: share + "ج.م"
    const sp1Id = stableDemoUuid("specialist", "sp-1");
    await page.goto(`/specialists/${sp1Id}?tab=services`);
    const firstShareInput = page.locator("table input[inputmode='decimal']").first();
    await expect(firstShareInput).toBeVisible();
    await assertNoAddonOverlap(page, "table input[inputmode='decimal']");
    await page.screenshot({ path: resolve(SHOTS_DIR, "rtl-specialist-matrix.png") });
  });
});
