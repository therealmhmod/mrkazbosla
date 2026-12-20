import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Declare your Neon services here
  preview: {
    // Browser origins that may open Realtime subscriptions. Add the
    // production origin here before the first hosted deploy.
    realtime: { allowedOrigins: ["http://localhost:3000"] },
  },
  auth: true,
  aiGateway: true,
  functions: {
    hello: { name: "Hello World", source: "./hello.ts" },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // Long-lived dev/test branches must not auto-expire; short-lived
      // preview branches (anything else) expire after 30 days.
      if (branch.name === "dev" || branch.name === "test") return {};
      return { ttl: "30d" };
    }
    // Existing branch: no changes
    return {};
  },
});
