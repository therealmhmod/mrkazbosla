import { readFileSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// drizzle-kit does not load .env.local itself; fill DATABASE_URL(_UNPOOLED)
// from it when the shell/CI has not provided them. Never print the value.
function loadLocalEnv(): void {
  try {
    const content = readFileSync(new URL(".env.local", import.meta.url)).toString("utf8");
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^([^#=\s]+)=(.*)$/);
      if (match && process.env[match[1]] === undefined) {
        process.env[match[1]] = match[2].trim().replace(/^"|"$/g, "");
      }
    }
  } catch {
    // No .env.local (CI): rely on real environment variables.
  }
}

loadLocalEnv();

// Migrations run over the direct (unpooled) connection, never the pooled one.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "";

export default defineConfig({
  schema: "./src/db/schema",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: { url },
});
