import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

import type { StaffUser } from "@/lib/auth/server";
import { assertDemoModeSafe } from "@/lib/demo-mode";

import { ensureDemoDbReady } from "./loader";

export const DEMO_LOGIN_EMAIL = "demo@bousla.demo";
export const DEMO_LOGIN_PASS = "demo1234";
export const DEMO_SESSION_COOKIE = "bousla_demo_session_token";

export const DEMO_STAFF_USER: StaffUser = {
  id: "demo-staff-1",
  email: DEMO_LOGIN_EMAIL,
  name: "الاستقبال (تجريبي)",
};

// Local-only static signing key for demo session cookies (never used in production).
const DEMO_SIGNING_KEY = "bousla-local-demo-only-signing-key-v1";

function signPayload(payload: string): string {
  return createHmac("sha256", DEMO_SIGNING_KEY).update(payload).digest("base64url");
}

function createSignedDemoCookieValue(): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: DEMO_STAFF_USER.id, email: DEMO_STAFF_USER.email, v: 1 }),
    "utf8",
  ).toString("base64url");
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

function verifySignedDemoCookieValue(raw: string | undefined): boolean {
  if (!raw) return false;
  const parts = raw.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expected = signPayload(payload);
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function parseCookieHeader(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export async function signInWithDemoEmail(input: {
  email: string;
  password: string;
}): Promise<{ error: { code: string } | null }> {
  assertDemoModeSafe();
  const emailOk = input.email.trim().toLowerCase() === DEMO_LOGIN_EMAIL;
  const passOk = input.password === DEMO_LOGIN_PASS;
  if (!emailOk || !passOk) {
    return { error: { code: "invalid_credentials" } };
  }

  await ensureDemoDbReady();
  const store = await cookies();
  store.set(DEMO_SESSION_COOKIE, createSignedDemoCookieValue(), {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return { error: null };
}

export async function getDemoStaffUser(): Promise<StaffUser | null> {
  assertDemoModeSafe();
  const store = await cookies();
  const token = store.get(DEMO_SESSION_COOKIE)?.value;
  if (!verifySignedDemoCookieValue(token)) {
    return null;
  }
  await ensureDemoDbReady();
  return DEMO_STAFF_USER;
}

export async function handleDemoAuthRequest(
  request: Request,
  pathSegments: string[],
): Promise<Response> {
  assertDemoModeSafe();
  const subPath = pathSegments.join("/");

  // Public sign-up remains impossible in demo mode, matching production.
  if (subPath.startsWith("sign-up")) {
    return Response.json(
      { code: "EMAIL_PASSWORD_SIGN_UP_DISABLED", message: "Sign up is disabled" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (subPath === "sign-out" && request.method === "POST") {
    return Response.json(
      { success: true },
      {
        status: 200,
        headers: {
          "Set-Cookie": `${DEMO_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
          "Cache-Control": "private, no-store",
        },
      },
    );
  }

  if (subPath === "get-session" && request.method === "GET") {
    const raw = parseCookieHeader(request.headers.get("cookie"), DEMO_SESSION_COOKIE);
    if (!verifySignedDemoCookieValue(raw)) {
      return Response.json(
        { user: null, session: null },
        { status: 200, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    await ensureDemoDbReady();
    return Response.json(
      {
        user: DEMO_STAFF_USER,
        session: { id: "demo-session-1", userId: DEMO_STAFF_USER.id },
      },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (subPath === "sign-in/email" && request.method === "POST") {
    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      password?: string;
    };
    const emailOk =
      typeof body.email === "string" && body.email.trim().toLowerCase() === DEMO_LOGIN_EMAIL;
    const passOk = body.password === DEMO_LOGIN_PASS;
    if (!emailOk || !passOk) {
      return Response.json(
        { code: "invalid_credentials", message: "Invalid email or password" },
        { status: 401, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    await ensureDemoDbReady();
    const value = createSignedDemoCookieValue();
    return Response.json(
      { user: DEMO_STAFF_USER },
      {
        status: 200,
        headers: {
          "Set-Cookie": `${DEMO_SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`,
          "Cache-Control": "private, no-store",
        },
      },
    );
  }

  return Response.json({ error: "NOT_FOUND" }, { status: 404 });
}
