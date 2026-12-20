import "server-only";

import { createNeonAuth } from "@neon/auth/next/server";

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
    cookies: { secret: getAuthCookieSecret() },
  });
}

/**
 * The signed-in staff user, or null when signed out / another user.
 * Pass the user id the page was loaded for; a different signed-in user
 * counts as signed out (prevents stale tabs acting as someone else).
 */
export async function getStaffUser(pageUserId?: string): Promise<StaffUser | null> {
  const { data, error } = await getAuth().getSession();
  if (error) {
    // No message content is logged: it may carry upstream/auth details.
    console.warn("[auth] getSession failed", error.code);
    return null;
  }
  const user = data?.user ?? null;
  if (!user) return null;
  if (pageUserId !== undefined && user.id !== pageUserId) return null;
  return { id: user.id, email: user.email, name: user.name ?? null };
}
