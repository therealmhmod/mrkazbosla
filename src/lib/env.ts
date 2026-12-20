import "server-only";

import { getEnvValue } from "@/lib/cloudflare";

// Lazy env access on purpose: `next build` and workerd import server modules
// before runtime secrets exist in some environments. Nothing here runs at
// module scope, and secrets are only ever read on the server.

function required(name: string): string {
  const value = getEnvValue(name);
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. See .env.example (local) or DEPLOY.md (production).`,
    );
  }
  return value;
}

/** Pooled connection string for normal app query traffic. */
export function getDatabaseUrl(): string {
  // postgres.js handles sslmode itself; strip Neon's pg-style param if present.
  return required("DATABASE_URL").replace("sslmode=require", "sslmode=verify-full");
}

/** Direct (unpooled) connection string for migrations and admin tasks. */
export function getDatabaseUrlUnpooled(): string {
  return required("DATABASE_URL_UNPOOLED").replace("sslmode=require", "sslmode=verify-full");
}

/** Database name from the connection string (used by Neon Realtime sealing). */
export function getDatabaseName(): string {
  return new URL(required("DATABASE_URL")).pathname.slice(1) || "neondb";
}

export function getAuthBaseUrl(): string {
  return required("NEON_AUTH_BASE_URL");
}

export function getAuthJwksUrl(): string | undefined {
  return getEnvValue("NEON_AUTH_JWKS_URL");
}

export function getAuthCookieSecret(): string {
  return required("NEON_AUTH_COOKIE_SECRET");
}

export function getRealtimeUrl(): string {
  return required("NEON_REALTIME_URL");
}

export function getRealtimeSecret(): string {
  return required("NEON_REALTIME_SECRET");
}
