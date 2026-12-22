import { expect, test } from "@playwright/test";

import { AUTH_FILE } from "../support/auth";

test.use({ storageState: undefined });

test("file route rejects unauthenticated access and traversal keys", async ({ browser }) => {
  const anon = await browser.newContext({ storageState: undefined });
  const anonPage = await anon.newPage();
  const res = await anonPage.request.get("/api/files/assessments/00000000-0000-0000-0000-000000000000.pdf");
  expect(res.status()).toBe(401);
  await anon.close();

  const authed = await browser.newContext({ storageState: AUTH_FILE });
  const page = await authed.newPage();
  for (const path of [
    "/api/files/%2e%2e%2f%2e%2e%2fsecret",
    "/api/files/assessments/%2e%2e%2fsecret.pdf",
    "/api/files/assessments/missing.pdf",
  ]) {
    const r = await page.request.get(path);
    expect([400, 404]).toContain(r.status());
  }
  await authed.close();
});

test("upload endpoint rejects executables and unauthenticated uploads", async ({ browser }) => {
  const authed = await browser.newContext({ storageState: AUTH_FILE });
  const page = await authed.newPage();
  const exe = await page.request.post("/api/files/upload", {
    multipart: {
      file: {
        name: "evil.pdf.exe",
        mimeType: "application/pdf",
        buffer: Buffer.from("MZ\x90\x00 not a pdf"),
      },
    },
  });
  expect(exe.status()).toBe(415);
  await authed.close();

  const anon = await browser.newContext({ storageState: undefined });
  const anonPage = await anon.newPage();
  const unauth = await anonPage.request.post("/api/files/upload", {
    multipart: {
      file: {
        name: "report.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4 hello"),
      },
    },
  });
  expect(unauth.status()).toBe(401);
  await anon.close();
});
