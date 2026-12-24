import "server-only";

import type { Db } from "@/db";
import type { StaffUser } from "@/lib/auth/server";

function notAvailable(): never {
  throw new Error("DEMO_MODE_UNAVAILABLE: Demo runtime is excluded from production builds.");
}

export function createDemoRequestDb(): { db: Db; close: () => Promise<void> } {
  notAvailable();
}

export async function ensureDemoDbReady(): Promise<void> {
  notAvailable();
}

export async function resetDemoRuntimeData(): Promise<unknown> {
  notAvailable();
}

export async function getDemoStaffUser(): Promise<StaffUser | null> {
  notAvailable();
}

export async function signInWithDemoEmail(input: {
  email: string;
  password: string;
}): Promise<{ error: { code: string } | null }> {
  void input;
  notAvailable();
}

export async function handleDemoAuthRequest(
  request: Request,
  pathSegments: string[],
): Promise<Response> {
  void request;
  void pathSegments;
  notAvailable();
}
