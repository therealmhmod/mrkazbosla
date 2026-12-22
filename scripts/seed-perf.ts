import postgres from "postgres";
import { loadEnvFiles } from "./load-env";

loadEnvFiles([".env.perf.local"]);

if (process.env.NEON_BRANCH !== "perf") {
  console.error(`Refusing to seed perf dataset: NEON_BRANCH is "${process.env.NEON_BRANCH}", expected "perf".`);
  process.exit(1);
}

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL missing in .env.perf.local");
  process.exit(1);
}

// Deterministic Mulberry32 PRNG (fixed seed for reproducible benchmarks)
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  "أحمد", "محمد", "يوسف", "عمر", "كريم", "طارق", "خالد", "مصطفى", "إبراهيم", "علي",
  "سارة", "مريم", "نور", "سلمى", "منى", "هدى", "آمال", "ياسمين", "دينا", "فاطمة",
];
const LAST_NAMES = [
  "محمود", "حسن", "حسين", "عبدالله", "السيد", "إسماعيل", "رمضان", "فتحي", "سليمان", "عادل",
  "سمير", "نبيل", "كمال", "هشام", "وليد", "شريف", "ماجد", "أيمن", "عمرو", "صلاح",
];
const SPEC_COLORS = [
  "#9A7208", "#1D4ED8", "#15803D", "#B45309", "#7C3AED",
  "#BE123C", "#0F766E", "#4338CA", "#C2410C", "#0369A1",
];

async function main() {
  const sql = postgres(url!, { max: 2, prepare: false, idle_timeout: 30 });
  const rng = createRng(20261222);
  const t0 = Date.now();

  try {
    // Enable pg_stat_statements on perf branch
    await sql`CREATE EXTENSION IF NOT EXISTS pg_stat_statements`;

    // Check if already seeded (>= 2500 clients)
    const [{ cnt: existingClients }] = await sql<{ cnt: number }[]>`SELECT COUNT(*)::int AS cnt FROM clients`;
    if (existingClients >= 2500) {
      console.log(`perf branch already seeded (${existingClients} clients). Run npm run perf:reset to rebuild.`);
      return;
    }

    console.log("Seeding perf branch: 10 specialists, 20 services, 3,000 clients, 40,000 appointments, 30,000 attended sessions, 12,000 payments, 3 heavy clients...");

    // 1. 10 specialists
    const specValues = Array.from({ length: 10 }, (_, i) => ({
      name: `د. أخصائي أداء ${i + 1}`,
      specialty: i % 3 === 0 ? "طب نفسي" : i % 3 === 1 ? "تعديل سلوك" : "دعم أسري",
      phone: `010900000${String(i).padStart(2, "0")}`,
      color: SPEC_COLORS[i]!,
      active: true,
    }));
    const specRows = await sql<{ id: string }[]>`
      INSERT INTO specialists ${sql(specValues, "name", "specialty", "phone", "color", "active")}
      RETURNING id
    `;
    const specIds = specRows.map((r) => r.id);

    // Working hours Sat-Thu 09:00-21:00
    const hoursValues: Array<{ specialist_id: string; day_of_week: number; is_day_off: boolean; start_time: string; end_time: string }> = [];
    for (const sid of specIds) {
      for (let d = 0; d < 7; d += 1) {
        hoursValues.push({
          specialist_id: sid,
          day_of_week: d,
          is_day_off: d === 5,
          start_time: "09:00",
          end_time: "21:00",
        });
      }
    }
    await sql`INSERT INTO specialist_hours ${sql(hoursValues, "specialist_id", "day_of_week", "is_day_off", "start_time", "end_time")}`;

    // 2. 20 services (3 assessments)
    const svcValues = Array.from({ length: 20 }, (_, i) => ({
      name: i < 3 ? `اختبار تقييم أداء ${i + 1}` : `جلسة علاجية أداء ${i + 1}`,
      category: i < 3 ? "تقييم" : i % 2 === 0 ? "تعديل سلوك" : "طب نفسي",
      price: String(200 + (i % 5) * 30) + ".00",
      duration_minutes: 60,
      is_assessment: i < 3,
      active: true,
    }));
    const svcRows = await sql<{ id: string; price: string }[]>`
      INSERT INTO services ${sql(svcValues, "name", "category", "price", "duration_minutes", "is_assessment", "active")}
      RETURNING id, price
    `;
    const svcIds = svcRows.map((r) => r.id);

    // Matrix: every specialist offers all 20 services with fixed share = 100 or 120
    const matrixValues: Array<{ specialist_id: string; service_id: string; specialist_share: string }> = [];
    for (let si = 0; si < specIds.length; si += 1) {
      for (let vi = 0; vi < svcIds.length; vi += 1) {
        matrixValues.push({
          specialist_id: specIds[si]!,
          service_id: svcIds[vi]!,
          specialist_share: si % 2 === 0 ? "100.00" : "120.00",
        });
      }
    }
    await sql`INSERT INTO specialist_services ${sql(matrixValues, "specialist_id", "service_id", "specialist_share")}`;

    // 3. 3,000 clients (inserted in batches of 500)
    const clientIds: string[] = [];
    for (let batch = 0; batch < 6; batch += 1) {
      const rows = Array.from({ length: 500 }, (_, j) => {
        const idx = batch * 500 + j;
        const fn = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]!;
        const mn = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]!;
        const ln = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)]!;
        const prefix = idx < 3 ? `عميل كثيف ${idx + 1} — ` : "";
        return {
          full_name: `${prefix}${fn} ${mn} ${ln} ${idx + 1}`,
          phone: `010${String(10000000 + idx).slice(0, 8)}`,
          status: idx % 10 === 0 ? "inactive" : "active",
          default_discount: idx % 5 === 0 ? "20.00" : "0.00",
          created_at: new Date(Date.UTC(2025, 0, 1) + Math.floor(rng() * 365) * 86400_000),
        };
      });
      const inserted = await sql<{ id: string }[]>`
        INSERT INTO clients ${sql(rows, "full_name", "phone", "status", "default_discount", "created_at")}
        RETURNING id
      `;
      clientIds.push(...inserted.map((r) => r.id));
    }
    const heavyClientIds = clientIds.slice(0, 3);
    console.log(`Inserted ${clientIds.length} clients in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

    // 4. 12,000 payments (+ matching ledger entries) including 1,000 each for the 3 heavy clients
    const methods = ["cash", "vodafone_cash", "instapay"] as const;
    const payBatchSize = 1000;
    for (let b = 0; b < 12; b += 1) {
      const payRows = Array.from({ length: payBatchSize }, (_, j) => {
        const globalIdx = b * payBatchSize + j;
        const cid =
          globalIdx < 3000
            ? heavyClientIds[globalIdx % 3]!
            : clientIds[Math.floor(rng() * clientIds.length)]!;
        const amount = String(200 + Math.floor(rng() * 5) * 200) + ".00";
        const method = methods[globalIdx % 3]!;
        const paidAt = new Date(Date.UTC(2025, 0, 2) + Math.floor(rng() * 700) * 86400_000);
        return { client_id: cid, amount, method, kind: "deposit", paid_at: paidAt };
      });
      const insertedPays = await sql<{ id: string; client_id: string; amount: string; paid_at: Date }[]>`
        INSERT INTO payments ${sql(payRows, "client_id", "amount", "method", "kind", "paid_at")}
        RETURNING id, client_id, amount, paid_at
      `;
      const ledgerRows = insertedPays.map((p) => ({
        client_id: p.client_id,
        entry_type: "payment",
        amount: p.amount,
        ref_payment_id: p.id,
        created_at: p.paid_at,
      }));
      await sql`
        INSERT INTO ledger_entries ${sql(ledgerRows, "client_id", "entry_type", "amount", "ref_payment_id", "created_at")}
      `;
    }
    console.log(`Inserted 12,000 payments + ledger entries in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

    // 5. 40,000 non-overlapping appointments (4,000 per specialist = 4,000 distinct 1h slots from 2025-01-01 onward)
    // First 30,000 start as 'scheduled' so we run REAL mark_attended() on them!
    // Remaining 10,000 are split across 'no_show' (4,000), 'cancelled' (3,000), 'scheduled' future (3,000).
    // Heavy clients get 600 appointments each (total 1,600+ events each with their 1,000 payments!).
    const baseStartMs = Date.UTC(2025, 0, 1, 8, 0, 0);
    const apptBatchSize = 2000;
    const toAttendIds: string[] = [];

    for (let batch = 0; batch < 20; batch += 1) {
      const apptRows: Array<{
        client_id: string;
        specialist_id: string;
        service_id: string;
        starts_at: Date;
        ends_at: Date;
        status: string;
      }> = [];

      for (let j = 0; j < apptBatchSize; j += 1) {
        const g = batch * apptBatchSize + j;
        const specIdx = g % 10;
        const slotIdx = Math.floor(g / 10); // 0..3999 unique per specialist
        const dayOffset = Math.floor(slotIdx / 8); // 8 slots/day -> 500 days
        const hourOffset = slotIdx % 8; // 08:00..15:00 UTC
        const startsAt = new Date(baseStartMs + dayOffset * 86400_000 + hourOffset * 3600_000);
        const endsAt = new Date(startsAt.getTime() + 3600_000);

        const cid =
          g < 1800
            ? heavyClientIds[g % 3]!
            : clientIds[Math.floor(rng() * clientIds.length)]!;
        const status =
          g < 30000
            ? "scheduled" // will be attended via mark_attended()
            : g < 34000
              ? "no_show"
              : g < 37000
                ? "cancelled"
                : "scheduled";

        apptRows.push({
          client_id: cid,
          specialist_id: specIds[specIdx]!,
          service_id: svcIds[g % svcIds.length]!,
          starts_at: startsAt,
          ends_at: endsAt,
          status,
        });
      }

      const inserted = await sql<{ id: string }[]>`
        INSERT INTO appointments ${sql(apptRows, "client_id", "specialist_id", "service_id", "starts_at", "ends_at", "status")}
        RETURNING id
      `;
      if (batch < 15) {
        toAttendIds.push(...inserted.map((r) => r.id));
      }
    }
    console.log(`Inserted 40,000 appointments in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

    // 6. Run REAL mark_attended() on all 30,000 appointments in batches of 1,000 inside Postgres
    const attendBatch = 1000;
    for (let i = 0; i < toAttendIds.length; i += attendBatch) {
      const chunk = toAttendIds.slice(i, i + attendBatch);
      await sql`
        SELECT mark_attended(id)
        FROM unnest(${chunk}::uuid[]) AS t(id)
      `;
      if ((i + attendBatch) % 5000 === 0) {
        console.log(`  mark_attended progress: ${i + attendBatch} / ${toAttendIds.length} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
      }
    }

    // Spread attended_at timestamps to match appointment starts_at for realistic historical timeline & reports
    await sql`
      UPDATE sessions s
      SET attended_at = a.starts_at
      FROM appointments a
      WHERE s.appointment_id = a.id
    `;

    // Ensure client_specialist_links exist for attended sessions
    await sql`
      INSERT INTO client_specialist_links (client_id, specialist_id, started_at)
      SELECT client_id, specialist_id, MIN(attended_at)
      FROM sessions
      WHERE undone_at IS NULL
      GROUP BY client_id, specialist_id
      ON CONFLICT DO NOTHING
    `;

    // 7. Insert 600 assessment reports for assessment sessions
    await sql`
      INSERT INTO assessment_reports (session_id, client_id, test_name, result_summary)
      SELECT s.id, s.client_id, sv.name, 'نتيجة ضمن المتوسط'
      FROM sessions s
      JOIN services sv ON sv.id = s.service_id
      WHERE sv.is_assessment = true AND s.undone_at IS NULL
      LIMIT 600
      ON CONFLICT (session_id) DO NOTHING
    `;

    await sql`ANALYZE`;

    const [summary] = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM specialists) AS specialists,
        (SELECT COUNT(*)::int FROM services) AS services,
        (SELECT COUNT(*)::int FROM clients) AS clients,
        (SELECT COUNT(*)::int FROM appointments) AS appointments,
        (SELECT COUNT(*)::int FROM sessions WHERE undone_at IS NULL) AS sessions,
        (SELECT COUNT(*)::int FROM payments) AS payments,
        (SELECT COUNT(*)::int FROM ledger_entries) AS ledger_entries,
        (SELECT COUNT(*)::int FROM followups) AS followups,
        (SELECT COUNT(*)::int FROM assessment_reports) AS assessments
    `;
    console.log("PERF SEED COMPLETE:", JSON.stringify(summary));
    console.log("Heavy client IDs:", JSON.stringify(heavyClientIds));
    console.log(`Total time: ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
