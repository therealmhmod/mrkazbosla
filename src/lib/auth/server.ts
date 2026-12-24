import "server-only";

import { createNeonAuth } from "@neon/auth/next/server";
import { cookies } from "next/headers";
import { cache } from "react";

import { getDemoStaffUser } from "@/demo/runtime-bridge";
import { getBindings } from "@/lib/cloudflare";
import { assertDemoModeSafe, isDemoMode } from "@/lib/demo-mode";
import { getAuthBaseUrl, getAuthCookieSecret } from "@/lib/env";

export type StaffUser = {
  id: string;
  email: string;
  name?: string | null;
};

/**
 * A fresh Managed Neon Auth server instance for this request. Instances are
 * created per request (never cached in module scope) because Workers
 * bindings/env are per-request, and `createNeonAuth` validates the cookie
 * secret at construction time.
 */
export function getAuth() {
  return createNeonAuth({
    baseUrl: getAuthBaseUrl(),
    // Short signed session-data cache (60s): bounds the window in which a
    // replayed cookie is honored from cache after logout to ~1 minute.
    // Refresh inside RSC is handled by the fallback in getStaffUser below.
    cookies: { secret: getAuthCookieSecret(), sessionDataTtl: 60 },
  });
}

/**
 * Fallback session read that never writes cookies: forwards the request
 * cookies to Managed Auth directly. Used when the SDK's cache refresh tries
 * to set a cookie inside a Server Component (Next.js forbids that and the
 * SDK lets it throw, which would otherwise turn into an error page).
 */
async function getStaffUserViaUpstream(): Promise<StaffUser | null> {
  try {
    const store = await cookies();
    const header = store
      .getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
    if (!header.includes("session_token")) return null;
    const res = await fetch(`${getAuthBaseUrl()}/get-session`, {
      headers: { cookie: header },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    const user = (
      body as {
        user?: { id?: string; email?: string; name?: string | null };
        data?: { user?: { id?: string; email?: string; name?: string | null } };
        session?: { user?: { id?: string; email?: string; name?: string | null } };
      }
    )?.user ?? (body as { data?: { user?: never } })?.data?.user ?? (body as { session?: { user?: never } })?.session?.user;
    if (!user?.id || !user.email) return null;
    return { id: user.id, email: user.email, name: user.name ?? null };
  } catch {
    return null;
  }
}

const readStaffSessionCached = cache(async (): Promise<StaffUser | null> => {
  if (isDemoMode()) {
    assertDemoModeSafe(getBindings());
    return getDemoStaffUser();
  }
  try {
    const { data, error } = await getAuth().getSession();
    if (error) {
      // No message content is logged: it may carry upstream/auth details.
      console.warn("[auth] getSession failed", error.code);
      return null;
    }
    const raw = data?.user ?? null;
    return raw ? { id: raw.id, email: raw.email, name: raw.name ?? null } : null;
  } catch {
    // e.g. SDK cache-refresh trying to set a cookie inside an RSC render.
    return getStaffUserViaUpstream();
  }
});

/**
 * The signed-in staff user, or null when signed out / another user.
 * Memoized per request via React cache() so layout + page never validate twice.
 */
export async function getStaffUser(pageUserId?: string): Promise<StaffUser | null> {
  const user = await readStaffSessionCached();
  if (!user) return null;
  if (pageUserId !== undefined && user.id !== pageUserId) return null;
  return user;
}
