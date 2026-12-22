import "server-only";

import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Cloudflare bindings for the current request, or null outside Workers
 * (unit tests, plain `next dev` without the OpenNext dev init).
 * Never cache the result in a module-level variable: bindings are
 * per-request in the Workers runtime.
 */
export function getBindings(): Record<string, unknown> | null {
  try {
    const ctx = getCloudflareContext();
    return (ctx.env ?? null) as Record<string, unknown> | null;
  } catch {
    return null;
  }
}

/** A string env var from Worker bindings/secrets, falling back to process.env. */
export function getEnvValue(name: string): string | undefined {
  const fromBindings = getBindings()?.[name];
  if (typeof fromBindings === "string" && fromBindings.trim()) return fromBindings;
  const fromProcess = process.env[name];
  return fromProcess?.trim() ? fromProcess : undefined;
}

/** Schedule background cleanup via Cloudflare ctx.waitUntil when in Workers. */
export function scheduleCleanup(task: Promise<unknown>): void {
  try {
    const { ctx } = getCloudflareContext();
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(task.catch(() => {}));
      return;
    }
  } catch {
    // Outside Workers runtime; let the promise settle cleanly.
  }
  void task.catch(() => {});
}
