import "server-only";

import { redirect } from "next/navigation";

import { getStaffUser, type StaffUser } from "@/lib/auth/server";

export const LOGIN_PATH = "/login";

/**
 * The single authorization entry point. Every protected page, server action,
 * and route handler calls this first. Returns the staff user or null.
 */
export async function requireStaff(pageUserId?: string): Promise<StaffUser | null> {
  return getStaffUser(pageUserId);
}

/** For pages/layouts: signed-out visitors are sent to the login page. */
export async function requireStaffOrRedirect(pageUserId?: string): Promise<StaffUser> {
  const user = await requireStaff(pageUserId);
  if (!user) redirect(LOGIN_PATH);
  return user;
}
