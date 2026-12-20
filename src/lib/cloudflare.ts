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

export function getHyperdriveConnectionString(): string | undefined {
  const hyperdrive = getBindings()?.["HYPERDRIVE"] as { connectionString?: unknown } | undefined;
  const value = hyperdrive?.connectionString;
  if (typeof value !== "string") return undefined;
  // wrangler.jsonc ships a placeholder localConnectionString; never use it
  // as a real database target (local workerd falls back to DATABASE_URL).
  if (value.includes("placeholder")) return undefined;
  return value;
}

/** Minimal structural view of the R2 FILES binding used by the app. */
export interface FilesBucket {
  get(key: string): Promise<R2ObjectBodyLike | null>;
  put(key: string, value: Uint8Array): Promise<unknown>;
}

export interface R2ObjectBodyLike {
  arrayBuffer(): Promise<ArrayBuffer>;
  httpMetadata?: { contentType?: string };
  size: number;
}

export function getFilesBucket(): FilesBucket | null {
  const bucket = getBindings()?.["FILES"];
  return (bucket as FilesBucket | undefined) ?? null;
}
