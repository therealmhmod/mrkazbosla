import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";

import { settings } from "../src/db/schema";
import { loadEnvFiles } from "./load-env";

loadEnvFiles([process.env.BOUSLA_ENV_FILE ?? ".env.local"]);

const DEFAULT_SETTINGS = [
  { key: "followup_delay_days", value: "1" },
  {
    key: "whatsapp_template",
    value:
      "السلام عليكم أ/ {client_name}، نطمئن عليك بعد جلستك الأخيرة بتاريخ {last_session_date} مع {specialist_name}. يسعدنا تواصلك معنا في مركز بوصلة في أي وقت.",
  },
  { key: "center_phone", value: "" },
] as const;

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required.");
    process.exit(1);
  }
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool);
  try {
    for (const row of DEFAULT_SETTINGS) {
      await db
        .insert(settings)
        .values(row)
        .onConflictDoNothing({ target: settings.key });
    }
    console.log("db:bootstrap ok (minimal default settings ensured, 0 business rows).");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
