import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

import { AUTH_FILE, expectNoHorizontalOverflow } from "./support/auth";

test.use({ storageState: undefined });

function getTestDbUrl(): string {
  const content = readFileSync(resolve(process.cwd(), ".env.test.local"), "utf8");
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(/^TEST_DATABASE_URL=(.*)$/);
    if (m) return m[1].trim().replace(/^"|"$/g, "");
  }
  throw new Error("TEST_DATABASE_URL missing in .env.test.local");
}

async function assertZeroBoxOverlaps(locator: Locator, label: string) {
  const count = await locator.count();
  const boxes: Array<{ x: number; y: number; width: number; height: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const box = await locator.nth(i).boundingBox();
    if (box && box.width > 0 && box.height > 0) boxes.push(box);
  }
  const tol = 1; // 1px rounding tolerance
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const overlapX = a.x + a.width - tol > b.x && b.x + b.width - tol > a.x;
      const overlapY = a.y + a.height - tol > b.y && b.y + b.height - tol > a.y;
      expect(
        overlapX && overlapY,
        `${label}: boxes ${i} (${JSON.stringify(a)}) and ${j} (${JSON.stringify(b)}) overlap`,
      ).toBe(false);
    }
  }
}

test("Stage R4: redesigned timeline (3 views, RTL axis, zero overlaps, heavy 1500-event client, details panel, axe, screenshots)", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const sql = postgres(getTestDbUrl(), { max: 2, prepare: false });
  const stamp = String(Date.now()).slice(-6);

  let smallClientId = "";
  let transferClientId = "";
  let heavyClientId = "";

  try {
    // Seed 2 specialists + 1 service + 3 scenario clients directly on test branch
    const [specA] = await sql<{ id: string }[]>`
      INSERT INTO specialists (name, specialty, color, active)
      VALUES (${"د. سارة المسار " + stamp}, 'طب نفسي', '#9A7208', true)
      RETURNING id
    `;
    const [specB] = await sql<{ id: string }[]>`
      INSERT INTO specialists (name, specialty, color, active)
      VALUES (${"أ. كريم المسار " + stamp}, 'تعديل سلوك', '#1D4ED8', true)
      RETURNING id
    `;
    const [svc] = await sql<{ id: string }[]>`
      INSERT INTO services (name, category, price, duration_minutes, active)
      VALUES (${"جلسة مسار " + stamp}, 'تعديل سلوك', '220.00', 60, true)
      RETURNING id
    `;

    // (a) Small client with 3 events (registration + payment + 1 attended appointment/session)
    const [cSmall] = await sql<{ id: string }[]>`
      INSERT INTO clients (full_name, phone, status, created_at)
      VALUES (${"عميل مسار صغير " + stamp}, ${"01011" + stamp}, 'active', '2026-10-01T10:00:00Z')
      RETURNING id
    `;
    smallClientId = cSmall!.id;
    await sql`INSERT INTO client_specialist_links (client_id, specialist_id, started_at) VALUES (${smallClientId}, ${specA!.id}, '2026-10-05T10:00:00Z')`;
    await sql`INSERT INTO payments (client_id, amount, method, kind, paid_at) VALUES (${smallClientId}, '440.00', 'cash', 'deposit', '2026-10-02T10:00:00Z')`;
    const [aSmall] = await sql<{ id: string }[]>`
      INSERT INTO appointments (client_id, specialist_id, service_id, starts_at, ends_at, status)
      VALUES (${smallClientId}, ${specA!.id}, ${svc!.id}, '2026-10-05T10:00:00Z', '2026-10-05T11:00:00Z', 'attended')
      RETURNING id
    `;
    await sql`
      INSERT INTO sessions (appointment_id, client_id, specialist_id, service_id, attended_at, snapshot_price, snapshot_discount, snapshot_final_price, snapshot_specialist_share, snapshot_center_share)
      VALUES (${aSmall!.id}, ${smallClientId}, ${specA!.id}, ${svc!.id}, '2026-10-05T10:00:00Z', '220.00', '0.00', '220.00', '100.00', '120.00')
    `;

    // (b) Transfer client with 2 specialists across 3 months
    const [cTransfer] = await sql<{ id: string }[]>`
      INSERT INTO clients (full_name, phone, status, created_at)
      VALUES (${"عميل مسار تحويل " + stamp}, ${"01022" + stamp}, 'active', '2026-08-01T10:00:00Z')
      RETURNING id
    `;
    transferClientId = cTransfer!.id;
    await sql`INSERT INTO client_specialist_links (client_id, specialist_id, started_at, ended_at) VALUES (${transferClientId}, ${specA!.id}, '2026-08-05T10:00:00Z', '2026-09-20T10:00:00Z')`;
    await sql`INSERT INTO client_specialist_links (client_id, specialist_id, started_at) VALUES (${transferClientId}, ${specB!.id}, '2026-10-01T10:00:00Z')`;
    await sql`INSERT INTO payments (client_id, amount, method, kind, paid_at) VALUES (${transferClientId}, '1100.00', 'instapay', 'deposit', '2026-08-02T10:00:00Z')`;
    for (const [day, spId, st] of [
      ["2026-08-10", specA!.id, "attended"],
      ["2026-09-12", specA!.id, "no_show"],
      ["2026-10-15", specB!.id, "attended"],
    ] as const) {
      const [ap] = await sql<{ id: string }[]>`
        INSERT INTO appointments (client_id, specialist_id, service_id, starts_at, ends_at, status)
        VALUES (${transferClientId}, ${spId}, ${svc!.id}, ${day + "T10:00:00Z"}, ${day + "T11:00:00Z"}, ${st})
        RETURNING id
      `;
      if (st === "attended") {
        await sql`
          INSERT INTO sessions (appointment_id, client_id, specialist_id, service_id, attended_at, snapshot_price, snapshot_discount, snapshot_final_price, snapshot_specialist_share, snapshot_center_share)
          VALUES (${ap!.id}, ${transferClientId}, ${spId}, ${svc!.id}, ${day + "T10:00:00Z"}, '220.00', '0.00', '220.00', '100.00', '120.00')
        `;
      }
    }

    // (c) Heavy client with 1,500+ events (1,500 payments across 12 months so insert is <1s)
    const [cHeavy] = await sql<{ id: string }[]>`
      INSERT INTO clients (full_name, phone, status, created_at)
      VALUES (${"عميل مسار كثيف " + stamp}, ${"01033" + stamp}, 'active', '2026-01-01T08:00:00Z')
      RETURNING id
    `;
    heavyClientId = cHeavy!.id;
    await sql`INSERT INTO client_specialist_links (client_id, specialist_id, started_at) VALUES (${heavyClientId}, ${specA!.id}, '2026-01-05T10:00:00Z')`;
    await sql`INSERT INTO client_specialist_links (client_id, specialist_id, started_at) VALUES (${heavyClientId}, ${specB!.id}, '2026-06-05T10:00:00Z')`;
    await sql`
      INSERT INTO payments (client_id, amount, method, kind, restricted_specialist_id, paid_at)
      SELECT
        ${heavyClientId}::uuid,
        '220.00',
        'cash',
        'session_payment',
        CASE WHEN g % 2 = 0 THEN ${specA!.id}::uuid ELSE ${specB!.id}::uuid END,
        timestamp with time zone '2026-01-02T08:00:00Z' + (g * interval '5 hours')
      FROM generate_series(1, 1500) AS g
    `;
  } finally {
    await sql.end({ timeout: 5 });
  }

  mkdirSync(resolve(process.cwd(), "e2e/screenshots"), { recursive: true });
  const context = await browser.newContext({ storageState: AUTH_FILE, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  try {
    // --- Scenario A: Small client ---
    await page.goto(`/clients/${smallClientId}?tab=timeline`, { waitUntil: "networkidle" });
    await expect(page.getByTestId("timeline-summary-strip")).toBeVisible();
    await expect(page.getByTestId("timeline-swimlanes")).toBeVisible();
    await assertZeroBoxOverlaps(
      page.locator('[data-testid="timeline-marker"], [data-testid="timeline-cluster-chip"]'),
      "small-swimlanes",
    );
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage-r4-small-swimlanes-1280.png") });

    // Click an event marker -> consistent details panel opens, Escape closes
    await page.getByTestId("timeline-marker").first().click();
    await expect(page.getByRole("dialog", { name: "تفاصيل الحدث" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "تفاصيل الحدث" })).toHaveCount(0);

    // --- Scenario B: Transfer client (all 3 views, RTL axis order, zero overlaps, axe) ---
    await page.goto(`/clients/${transferClientId}?tab=timeline`, { waitUntil: "networkidle" });
    await expect(page.getByText("تحويل:")).toBeVisible();
    // Verify RTL axis order: oldest month is rightmost (higher x) than newest month
    const monthEls = page.getByTestId("timeline-axis-month");
    const mCount = await monthEls.count();
    expect(mCount).toBeGreaterThanOrEqual(3);
    const firstBox = await monthEls.first().boundingBox();
    const lastBox = await monthEls.last().boundingBox();
    expect(firstBox!.x).toBeGreaterThan(lastBox!.x);

    await assertZeroBoxOverlaps(
      page.locator('[data-testid="timeline-marker"], [data-testid="timeline-cluster-chip"]'),
      "transfer-swimlanes",
    );
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage-r4-transfer-swimlanes-1280.png") });

    // Mind map view (lazy-loaded) -> zero overlapping nodes
    await page.getByRole("link", { name: "الخريطة" }).click();
    await expect(page.getByTestId("timeline-mindmap")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("mindmap-node").first()).toBeVisible();
    await assertZeroBoxOverlaps(page.getByTestId("mindmap-node"), "transfer-mindmap");
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage-r4-transfer-map-1280.png") });

    // List view
    await page.getByRole("link", { name: "القائمة" }).click();
    await expect(page.getByTestId("timeline-list")).toBeVisible();
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage-r4-transfer-list-1280.png") });

    // Mobile 390px check on transfer client
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/clients/${transferClientId}?tab=timeline`, { waitUntil: "networkidle" });
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage-r4-transfer-swimlanes-390.png") });
    await page.setViewportSize({ width: 1280, height: 800 });

    // --- Scenario C: Heavy client (1,500+ events) ---
    const t0 = Date.now();
    await page.goto(`/clients/${heavyClientId}?tab=timeline`, { waitUntil: "networkidle" });
    const renderMs = Date.now() - t0;
    console.log(`R4_HEAVY_SWIMLANES_MS=${renderMs}`);
    await expect(page.getByTestId("timeline-cluster-chip").first()).toBeVisible();
    await assertZeroBoxOverlaps(
      page.locator('[data-testid="timeline-marker"], [data-testid="timeline-cluster-chip"]'),
      "heavy-swimlanes",
    );
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage-r4-heavy-swimlanes-1280.png") });

    // Expand a cluster chip lazily
    await page.getByTestId("timeline-cluster-chip").first().click();
    await expect(page.getByTestId("timeline-cluster-chip").first()).toHaveAttribute("aria-expanded", "true");

    // Heavy client mind map & paginated list
    await page.getByRole("link", { name: "الخريطة" }).click();
    await expect(page.getByTestId("timeline-mindmap")).toBeVisible({ timeout: 20_000 });
    await assertZeroBoxOverlaps(page.getByTestId("mindmap-node"), "heavy-mindmap");
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage-r4-heavy-map-1280.png") });

    await page.getByRole("link", { name: "القائمة" }).click();
    await expect(page.getByTestId("timeline-list")).toBeVisible();
    await expect(page.getByRole("button", { name: "عرض المزيد" })).toBeVisible();
    await page.screenshot({ path: resolve(process.cwd(), "e2e/screenshots/stage-r4-heavy-list-1280.png") });

    // Axe accessibility check on redesigned swimlanes view
    await page.goto(`/clients/${transferClientId}?tab=timeline`, { waitUntil: "networkidle" });
    const axe = await new AxeBuilder({ page }).analyze();
    const serious = axe.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    expect(serious, JSON.stringify(serious)).toEqual([]);
  } finally {
    await context.close();
  }
});
