import { resolve } from "node:path";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const isDemoBuild = process.env.DEMO_MODE === "1";

// Local `next dev` gets Cloudflare bindings from wrangler.jsonc;
// production builds and local demo mode are unaffected.
if (isDev && !isDemoBuild) {
  initOpenNextCloudflareForDev();
}

const contentSecurityPolicy = [
  "default-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  // Next.js production bundles need no eval; dev HMR (Turbopack) does.
  isDev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'",
  "connect-src 'self' ws: wss:",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-Frame-Options", value: "DENY" },
  // Never send HSTS over http://localhost in local demo mode; production always sends it.
  ...(isDemoBuild
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

// Authenticated app pages must never be stored by shared caches.
const protectedSources = [
  "/clients/:path*",
  "/clients",
  "/calendar/:path*",
  "/calendar",
  "/followups/:path*",
  "/followups",
  "/specialists/:path*",
  "/specialists",
  "/services/:path*",
  "/services",
  "/finance/:path*",
  "/finance",
  "/settings/:path*",
  "/settings",
  "/audit/:path*",
  "/audit",
  "/dashboard/:path*",
  "/dashboard",
  "/",
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  ...(isDemoBuild
    ? {
        distDir: process.env.NEXT_DIST_DIR || ".next-demo",
        serverExternalPackages: ["@electric-sql/pglite"],
      }
    : {
        // Production / Cloudflare builds exclude all demo code and PGlite
        // by aliasing the demo runtime bridge to a tiny throwing stub.
        turbopack: {
          resolveAlias: {
            "@/demo/runtime-bridge": "./src/lib/demo-noop-bridge.ts",
          },
        },
        webpack(config) {
          config.resolve = config.resolve ?? {};
          config.resolve.alias = {
            ...(config.resolve.alias ?? {}),
            "@/demo/runtime-bridge": resolve(process.cwd(), "src/lib/demo-noop-bridge.ts"),
          };
          return config;
        },
      }),
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...protectedSources.map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      })),
    ];
  },
};

export default nextConfig;
