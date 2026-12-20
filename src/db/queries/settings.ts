import "server-only";

import { eq } from "drizzle-orm";

import { settings, type Db } from "@/db";

export const SETTING_KEYS = {
  whatsappTemplate: "whatsapp_template",
  followupDelayDays: "followup_delay_days",
  weekStartDay: "week_start_day",
  centerPhone: "center_phone",
} as const;

export const DEFAULT_SETTINGS: Record<string, string> = {
  [SETTING_KEYS.whatsappTemplate]:
    "مرحباً {client_name}، معك مركز بوصلة. نطمئن عليك بعد جلستك الأخيرة مع {specialist_name} بتاريخ {last_session_date}. هل تحب نحجز موعدك القادم؟ للتواصل: {center_phone}",
  [SETTING_KEYS.followupDelayDays]: "1",
  [SETTING_KEYS.weekStartDay]: "6",
  [SETTING_KEYS.centerPhone]: "",
};

export async function getSetting(db: Db, key: string): Promise<string> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return row?.value ?? DEFAULT_SETTINGS[key] ?? "";
}

export async function getAllSettings(db: Db): Promise<Record<string, string>> {
  const rows = await db.select().from(settings);
  const merged = { ...DEFAULT_SETTINGS };
  for (const row of rows) merged[row.key] = row.value;
  return merged;
}
