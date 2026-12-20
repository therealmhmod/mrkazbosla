import { expect, test } from "@playwright/test";

test.use({ storageState: undefined });

test("sign-up endpoint is rejected (public signup disabled)", async ({ request }) => {
  const res = await request.post("/api/auth/sign-up/email", {
    data: {
      name: "Attacker",
      email: `attacker-${Date.now()}@example.com`,
      password: "Password123!long",
    },
  });
  const body = await res.json().catch(() => ({}));
  expect(res.status()).toBe(400);
  expect(JSON.stringify(body)).toContain("EMAIL_PASSWORD_SIGN_UP_DISABLED");
});

test("x-middleware-subrequest forgery does not bypass auth (CVE-2025-29927)", async ({ request }) => {
  for (const path of ["/", "/clients", "/calendar", "/finance", "/settings"]) {
    const res = await request.get(path, {
      headers: { "x-middleware-subrequest": "src/middleware:1" },
      maxRedirects: 0,
    });
    expect([307, 308, 302]).toContain(res.status());
    expect(res.headers().location ?? "").toContain("/login");
  }
});

test("security headers are present and X-Powered-By is removed", async ({ request }) => {
  const res = await request.get("/login");
  const headers = res.headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["permissions-policy"]).toContain("camera=()");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("unknown route returns the custom Arabic 404 with real HTTP 404 (signed out)", async ({
  request,
}) => {
  const res = await request.get("/this-route-does-not-exist-12345");
  expect(res.status()).toBe(404);
  const body = await res.text();
  expect(body).toContain("الصفحة غير موجودة");
  expect(body).toContain("العودة للرئيسية");
});
