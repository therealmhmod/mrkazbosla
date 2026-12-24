import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

const OUT_DIR = resolve(process.cwd(), "demo-output/search-qa");
mkdirSync(OUT_DIR, { recursive: true });

const LONG_QUERY =
  "عبد الرحمن محمود حسنين الشبراوي — 01000000001 — متابعة جلسات تعديل السلوك الأسبوعية";

test.describe("Topbar Global Search Box (RTL)", () => {
  test("badge never overlaps text area, hides on focus/value/mobile, Ctrl+K and Escape work, screenshots at 1920/1280/1024/390", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "تعبئة البيانات تلقائيًا" }).click();
    await page.getByRole("button", { name: "دخول" }).click();
    await page.waitForURL("**/");

    const header = page.locator("header").first();
    const input = header.locator('input[name="q"]');
    const kbd = header.getByTestId("global-search-kbd");
    const clearBtn = header.getByTestId("global-search-clear");

    for (const width of [1920, 1280, 1024, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(150);

      // Ensure blurred & empty before measuring
      await input.evaluate((el) => (el as HTMLInputElement).blur());
      await input.fill("");
      await input.evaluate((el) => (el as HTMLInputElement).blur());
      await page.waitForTimeout(100);

      // 1. Empty state
      await page.screenshot({
        path: resolve(OUT_DIR, `search-${width}-empty.png`),
        clip: { x: 0, y: 0, width, height: 120 },
      });

      if (width >= 768) {
        await expect(kbd).toBeVisible();
        await expect(kbd).toHaveAttribute("dir", "ltr");

        // Verify badge bounding box does NOT intersect the input's inner text area
        const metrics = await page.evaluate(() => {
          const inp = document.querySelector<HTMLInputElement>('header input[name="q"]')!;
          const badge = document.querySelector<HTMLElement>('[data-testid="global-search-kbd"]')!;
          const ir = inp.getBoundingClientRect();
          const br = badge.getBoundingClientRect();
          const cs = getComputedStyle(inp);
          const padLeft = parseFloat(cs.paddingLeft);
          const padRight = parseFloat(cs.paddingRight);
          return {
            textLeft: ir.left + padLeft,
            textRight: ir.right - padRight,
            badgeLeft: br.left,
            badgeRight: br.right,
            inputWidth: ir.width,
          };
        });

        // In RTL, the badge sits on the physical LEFT (logical end).
        // Its right edge must stay strictly to the left of textLeft (no intersection).
        expect(metrics.badgeRight).toBeLessThanOrEqual(metrics.textLeft + 0.5);
        if (width >= 1280) {
          expect(metrics.inputWidth).toBeGreaterThanOrEqual(360);
        }
      } else {
        await expect(kbd).toBeHidden();
      }

      // 2. Focused state (via Ctrl+K at 1280, direct focus elsewhere)
      if (width === 1280) {
        await page.keyboard.press("Control+k");
      } else {
        await input.focus();
      }
      await expect(input).toBeFocused();
      await expect(kbd).toBeHidden();
      await header.screenshot({ path: resolve(OUT_DIR, `search-${width}-focused.png`) });

      // 3. Long typed value state
      await input.fill(LONG_QUERY);
      await expect(kbd).toBeHidden();
      await expect(clearBtn).toBeVisible();
      await page.screenshot({
        path: resolve(OUT_DIR, `search-${width}-long.png`),
        clip: { x: 0, y: 0, width, height: 120 },
      });

      // Verify clear button does not intersect the text area either
      const clearMetrics = await page.evaluate(() => {
        const inp = document.querySelector<HTMLInputElement>('header input[name="q"]')!;
        const btn = document.querySelector<HTMLElement>('[data-testid="global-search-clear"]')!;
        const ir = inp.getBoundingClientRect();
        const br = btn.getBoundingClientRect();
        const cs = getComputedStyle(inp);
        const padLeft = parseFloat(cs.paddingLeft);
        return { textLeft: ir.left + padLeft, btnRight: br.right };
      });
      expect(clearMetrics.btnRight).toBeLessThanOrEqual(clearMetrics.textLeft + 0.5);

      // 4. Escape clears non-empty input, second Escape blurs it
      await input.press("Escape");
      await expect(input).toHaveValue("");
      await expect(input).toBeFocused();
      await input.press("Escape");
      await expect(input).not.toBeFocused();
    }

    // 5. Clear button clears typed value and keeps focus
    await page.setViewportSize({ width: 1280, height: 800 });
    await input.focus();
    await input.fill("كريم");
    await clearBtn.click();
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
  });
});
