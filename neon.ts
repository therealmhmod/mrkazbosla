import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Only Managed Neon Auth + Postgres are used in production.
  auth: true,
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      return {};
    }
    if (!branch.exists) {
      if (branch.name === "dev" || branch.name === "test") return {};
      return { ttl: "30d" };
    }
    return {};
  },
});
