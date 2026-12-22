import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

import { createStaffOnBranch } from "../scripts/create-staff";

test.use({ storageState: undefined });

function getTestDbUrl(): string {
  const content = readFileSync(resolve(process.cwd(), ".env.test.local"), "utf8");
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(/^TEST_DATABASE_URL=(.*)$/);
    if (m) return m[1].trim().replace(/^"|"$/g, "");
  }
  throw new Error("TEST_DATABASE_URL missing in .env.test.local");
}

function deleteNeonUserOnTest(userId: string) {
  const cmd = process.platform === "win32" ? "neon.cmd" : "neon";
  execFileSync(cmd, ["neon-auth", "user", "delete", userId, "--branch", "test", "--output", "json"], {
    input: "y\n",
    stdio: ["pipe", "pipe", "pipe"],
    timeout: 20_000,
    shell: process.platform === "win32",
  });
}

test("Stage R5: two throwaway staff sign in simultaneously, wrong password generic, deleted user rejected, signup disabled", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const stamp = String(Date.now()).slice(-7);
  const email1 = `throwaway1-${stamp}@example.com`;
  const email2 = `throwaway2-${stamp}@example.com`;

  // Create two throwaway staff users on the `test` branch (never using dev Reception accounts).
  const user1 = await createStaffOnBranch({
    name: `Staff One ${stamp}`,
    email: email1,
    branch: "test",
    allowProduction: false,
  });
  const user2 = await createStaffOnBranch({
    name: `Staff Two ${stamp}`,
    email: email2,
    branch: "test",
    allowProduction: false,
  });

  const ctx1 = await browser.newContext({ storageState: undefined });
  const ctx2 = await browser.newContext({ storageState: undefined });
  const p1 = await ctx1.newPage();
  const p2 = await ctx2.newPage();

  try {
    // 1. Wrong password fails with generic Arabic error
    await p1.goto("/login");
    await p1.locator("#email").fill(user1.email);
    await p1.locator("#password").fill("WrongPassword123!xyz");
    await p1.getByRole("button", { name: "دخول" }).click();
    await expect(p1.locator('p[role="alert"]')).toContainText("غير صحيحة");

    // 2. Both staff sign in simultaneously in two separate browser contexts
    await p1.locator("#email").fill(user1.email);
    await p1.locator("#password").fill(user1.password);
    await p1.getByRole("button", { name: "دخول" }).click();
    await p1.waitForURL("**/");
    await expect(p1.getByLabel("القائمة الرئيسية")).toBeVisible();

    await p2.goto("/login");
    await p2.locator("#email").fill(user2.email);
    await p2.locator("#password").fill(user2.password);
    await p2.getByRole("button", { name: "دخول" }).click();
    await p2.waitForURL("**/");
    await expect(p2.getByLabel("القائمة الرئيسية")).toBeVisible();

    // Both navigate independently without interfering
    await Promise.all([
      p1.goto("/clients", { waitUntil: "networkidle" }),
      p2.goto("/finance", { waitUntil: "networkidle" }),
    ]);
    await expect(p1.getByRole("heading", { name: "العملاء" })).toBeVisible();
    await expect(p2.getByRole("heading", { name: "المالية" })).toBeVisible();

    // 3. Sign-up endpoint remains rejected
    const signup = await p1.request.post("/api/auth/sign-up/email", {
      data: { name: "Probe", email: `probe-${stamp}@example.com`, password: "Password123!long" },
    });
    expect(signup.status()).toBe(400);
    expect(JSON.stringify(await signup.json().catch(() => ({})))).toContain(
      "EMAIL_PASSWORD_SIGN_UP_DISABLED",
    );

    // 4. Delete user2 and verify they can no longer sign in
    const sql = postgres(getTestDbUrl(), { max: 1, prepare: false });
    let id1 = "";
    let id2 = "";
    try {
      const rows = await sql<{ id: string; email: string }[]>`
        SELECT id, email FROM neon_auth."user" WHERE lower(email) IN (${email1}, ${email2})
      `;
      id1 = rows.find((r) => r.email.toLowerCase() === email1)?.id ?? "";
      id2 = rows.find((r) => r.email.toLowerCase() === email2)?.id ?? "";
    } finally {
      await sql.end({ timeout: 5 });
    }
    expect(id2).toBeTruthy();
    deleteNeonUserOnTest(id2);

    const ctxRemoved = await browser.newContext({ storageState: undefined });
    const pRemoved = await ctxRemoved.newPage();
    await pRemoved.goto("/login");
    await pRemoved.locator("#email").fill(user2.email);
    await pRemoved.locator("#password").fill(user2.password);
    await pRemoved.getByRole("button", { name: "دخول" }).click();
    await expect(pRemoved.locator('p[role="alert"]')).toContainText("غير صحيحة");
    await ctxRemoved.close();

    // Clean up user1 too so test branch stays tidy
    if (id1) deleteNeonUserOnTest(id1);
  } finally {
    await ctx1.close();
    await ctx2.close();
  }
});
