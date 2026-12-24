/**
 * Wipe `data/demo/.runtime/` and rebuild the embedded PGlite demo database
 * from `data/demo/*.json`, then run the full financial reconciliation check.
 */
import { closeDemoDb } from "../src/demo/db";
import { resetDemoRuntimeData } from "../src/demo/loader";

// Strip any external DB/Auth env vars so local .env files never trigger the guard.
for (const key of [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "TEST_DATABASE_URL",
  "NEON_AUTH_BASE_URL",
  "NEON_REALTIME_URL",
]) {
  delete process.env[key];
}
process.env.DEMO_MODE = "1";
(process.env as Record<string, string | undefined>).APP_ENV = "demo";

async function main() {
  try {
    const report = await resetDemoRuntimeData();
    console.log(
      `demo:reset ok — reconciled ${report.clientsChecked} clients, ` +
        `${report.sessionsChecked} sessions, ${report.specialistsChecked} specialists, ` +
        `${report.assessmentsChecked} assessments`,
    );
  } finally {
    await closeDemoDb();
  }
}

main().catch((err: unknown) => {
  console.error("demo:reset failed:", err);
  process.exit(1);
});
