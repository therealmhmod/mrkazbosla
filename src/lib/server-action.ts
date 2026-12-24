import "server-only";

import type { ZodType } from "zod";

import { createRequestDb, type Db } from "@/db";
import type { StaffUser } from "@/lib/auth/server";
import { ar } from "@/lib/i18n/ar";
import { maybeSlowModeDelay } from "@/lib/slow-mode";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail<T>(error: string): ActionResult<T> {
  return { ok: false, error };
}

/** Arabic field messages from a Zod failure (first message per field). */
export function zodFieldErrors(error: { issues: Array<{ path: PropertyKey[]; message: string }> }): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_";
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

export type ActionContext = { user: StaffUser; db: Db };

type Guard = (pageUserId?: string) => Promise<StaffUser | null>;

/**
 * Shared server-action pipeline: requireStaff() first, then Zod-parse, then
 * run. `guard` is injectable only so unit tests can prove unauthenticated
 * rejection without a live session.
 */
async function defaultGuard(pageUserId?: string) {
  // Lazy: keeps the auth SDK (and next/headers) out of this module's static
  // graph so guard logic can be unit-tested with an injected guard.
  const { requireStaff } = await import("@/lib/require-staff");
  return requireStaff(pageUserId);
}

export async function withStaffAction<TInput, T>(
  schema: ZodType<TInput>,
  raw: unknown,
  handler: (input: TInput, ctx: ActionContext) => Promise<T>,
  guard: Guard = defaultGuard,
): Promise<ActionResult<T>> {
  const user = await guard();
  if (!user) return fail(ar.actionErrors.unauthorized);

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: ar.actionErrors.invalidInput,
      fieldErrors: zodFieldErrors(parsed.error),
    };
  }

  const { db, close } = createRequestDb();
  try {
    await maybeSlowModeDelay();
    const data = await handler(parsed.data, { user, db });
    return ok(data);
  } catch (error) {
    if (error instanceof ActionError) return fail(error.message);
    console.error("[action] unexpected failure");
    return fail(ar.actionErrors.generic);
  } finally {
    await close();
  }
}

export class ActionError extends Error {}
