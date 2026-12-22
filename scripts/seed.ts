// Seed realistic Arabic demo data (idempotent: skips when already seeded).
// Development branch only by default (db-connection guard refuses production).
import { eq } from "drizzle-orm";
import postgres from "postgres";

import {
  auditLog,
  clientRelations,
  clientSpecialistLinks,
  clients,
  services,
  settings,
  specialistHours,
  specialistServices,
  specialists,
} from "../src/db/schema";
import { assertNeverProduction, createDb, getDbConnectionStringForScripts } from "./db-connection";

const SPECIALISTS = [
  { key: "s1", name: "د. أحمد سامي", specialty: "طب نفسي", phone: "01005552201", color: "#9A7208", active: true },
  { key: "s2", name: "أ. منى عادل", specialty: "تعديل سلوك", phone: "01113204488", color: "#2563EB", active: true },
  { key: "s3", name: "أ. هبة الشريف", specialty: "دعم أسري وعلاج زواجي", phone: "01229041176", color: "#B45309", active: true },
  { key: "s4", name: "د. كريم فؤاد", specialty: "اختبارات وتقييم نفسي", phone: "01557813302", color: "#9F1239", active: true },
  { key: "s5", name: "أ. سارة نبيل", specialty: "تعديل سلوك", phone: "01096627710", color: "#57534E", active: false },
] as const;

const SERVICES = [
  { key: "v1", name: "جلسة طب نفسي", category: "طب نفسي", price: "450.00", durationMinutes: 45, isAssessment: false, active: true },
  { key: "v2", name: "كشف أولي", category: "طب نفسي", price: "300.00", durationMinutes: 30, isAssessment: false, active: true },
  { key: "v3", name: "جلسة تعديل سلوك", category: "تعديل سلوك", price: "220.00", durationMinutes: 60, isAssessment: false, active: true },
  { key: "v4", name: "اختبار ذكاء", category: "اختبارات", price: "600.00", durationMinutes: 90, isAssessment: true, active: true },
  { key: "v5", name: "مقياس تقييم التوحد CARS", category: "اختبارات", price: "750.00", durationMinutes: 90, isAssessment: true, active: true },
  { key: "v6", name: "جلسة علاج زواجي", category: "علاج زواجي", price: "500.00", durationMinutes: 60, isAssessment: false, active: true },
  { key: "v7", name: "جلسة دعم أسري", category: "دعم أسري", price: "350.00", durationMinutes: 60, isAssessment: false, active: true },
  { key: "v8", name: "جلسة جماعية للمراهقين", category: "تعديل سلوك", price: "150.00", durationMinutes: 90, isAssessment: false, active: false },
] as const;

// [specialistKey, serviceKey, fixedShareEgp]
const SHARES: Array<[string, string, string]> = [
  ["s1", "v1", "250.00"],
  ["s1", "v2", "170.00"],
  ["s2", "v3", "130.00"],
  ["s2", "v8", "80.00"],
  ["s3", "v7", "200.00"],
  ["s3", "v6", "280.00"],
  ["s4", "v4", "320.00"],
  ["s4", "v5", "400.00"],
  ["s5", "v3", "120.00"],
];

type ClientSeed = {
  key: string;
  fullName: string;
  phone: string;
  dateOfBirth: string | null;
  gender: "male" | "female";
  isChild: boolean;
  guardianName?: string;
  guardianRelation?: string;
  guardianPhone?: string;
  caseSummary: string;
  status: "new" | "active" | "inactive";
  links: Array<{ specialist: string; ended: boolean }>;
};

const CLIENTS: ClientSeed[] = [
  {
    key: "c1", fullName: "يوسف محمود عبد الرحمن", phone: "01001234567", dateOfBirth: "2017-05-14",
    gender: "male", isChild: true, guardianName: "ريهام سعيد", guardianRelation: "الأم", guardianPhone: "01009876543",
    caseSummary: "طفل في الصف الرابع الابتدائي، حضر مع والدته بسبب نوبات غضب متكررة وصعوبة في الالتزام بالتعليمات داخل الفصل.",
    status: "active",
    links: [
      { specialist: "s1", ended: false },
      { specialist: "s2", ended: true },
      { specialist: "s3", ended: false },
      { specialist: "s4", ended: true },
    ],
  },
  {
    key: "c2", fullName: "مريم حسن علي", phone: "01124567890", dateOfBirth: "1999-03-02",
    gender: "female", isChild: false,
    caseSummary: "اكتئاب متوسط، ملتزمة بالجلسات.",
    status: "active", links: [{ specialist: "s1", ended: false }],
  },
  {
    key: "c3", fullName: "عمر خالد إبراهيم", phone: "01283349012", dateOfBirth: "2019-08-21",
    gender: "male", isChild: true, guardianName: "خالد إبراهيم", guardianRelation: "الأب", guardianPhone: "01283349013",
    caseSummary: "نوبات غضب في المدرسة، تحسن ملحوظ بعد خطة المكافآت.",
    status: "active", links: [{ specialist: "s2", ended: false }],
  },
  {
    key: "c4", fullName: "نور الهدى مصطفى", phone: "01552106643", dateOfBirth: "1992-11-30",
    gender: "female", isChild: false,
    caseSummary: "قلق عام، بدأت دواء جديد منذ أسبوعين — متابعة الأعراض الجانبية.",
    status: "active", links: [{ specialist: "s1", ended: false }],
  },
  {
    key: "c5", fullName: "سلمى طارق الشافعي", phone: "01098771234", dateOfBirth: "1995-06-17",
    gender: "female", isChild: false,
    caseSummary: "علاج زواجي — الجلسة الخامسة، تقدم في مهارات الحوار.",
    status: "active", links: [{ specialist: "s3", ended: false }],
  },
  {
    key: "c6", fullName: "فاطمة الزهراء عادل", phone: "01140905521", dateOfBirth: "2011-01-09",
    gender: "female", isChild: true, guardianName: "عادل محمود", guardianRelation: "الأب", guardianPhone: "01140905522",
    caseSummary: "صعوبات في التواصل مع الأسرة، ألغت آخر موعد.",
    status: "active", links: [{ specialist: "s3", ended: false }, { specialist: "s2", ended: false }],
  },
  {
    key: "c7", fullName: "كريم ياسر منصور", phone: "01276653390", dateOfBirth: "2015-04-25",
    gender: "male", isChild: true, guardianName: "ياسر منصور", guardianRelation: "الأب", guardianPhone: "01276653391",
    caseSummary: "يحتاج تقييم ذكاء قبل بداية العام الدراسي.",
    status: "new", links: [{ specialist: "s4", ended: false }],
  },
  {
    key: "c8", fullName: "هاجر إبراهيم سليمان", phone: "01014482097", dateOfBirth: "1984-09-12",
    gender: "female", isChild: false,
    caseSummary: "اضطراب نوم، تحسن بعد تعديل الجرعة.",
    status: "active", links: [{ specialist: "s1", ended: false }],
  },
  {
    key: "c9", fullName: "زياد عمرو السيد", phone: "01227138854", dateOfBirth: "2020-02-08",
    gender: "male", isChild: true, guardianName: "عمرو السيد", guardianRelation: "الأب", guardianPhone: "01227138855",
    caseSummary: "لم يحضر اليوم، تأكيد موعد الثلاثاء مع ولي الأمر.",
    status: "active", links: [{ specialist: "s2", ended: false }],
  },
  {
    key: "c10", fullName: "ليلى منصور فهمي", phone: "01503027718", dateOfBirth: "2003-07-19",
    gender: "female", isChild: false,
    caseSummary: "توقفت عن الحضور منذ شهر، تحتاج تواصل لطيف.",
    status: "inactive", links: [{ specialist: "s3", ended: false }],
  },
  {
    key: "c11", fullName: "ملك محمود عبد الرحمن", phone: "01054433221", dateOfBirth: "2013-10-03",
    gender: "female", isChild: true, guardianName: "ريهام سعيد", guardianRelation: "الأم", guardianPhone: "01009876543",
    caseSummary: "أخت يوسف، متابعة انتباه وتركيز.",
    status: "active", links: [{ specialist: "s2", ended: false }],
  },
  {
    key: "c12", fullName: "ريهام سعيد عبد الله", phone: "01009876543", dateOfBirth: "1990-12-01",
    gender: "female", isChild: false,
    caseSummary: "عميلة دعم أسري، والدة يوسف وملك.",
    status: "active", links: [{ specialist: "s3", ended: false }],
  },
  {
    key: "c13", fullName: "آدم طارق حسن", phone: "01117776655", dateOfBirth: "2018-03-27",
    gender: "male", isChild: true, guardianName: "طارق حسن", guardianRelation: "الأب", guardianPhone: "01117776656",
    caseSummary: "فرط حركة وتشتت انتباه.",
    status: "new", links: [{ specialist: "s2", ended: false }],
  },
  {
    key: "c14", fullName: "هدى سامي عبد العزيز", phone: "01229998877", dateOfBirth: "1997-05-05",
    gender: "female", isChild: false,
    caseSummary: "ضغوط عمل وقلق اجتماعي.",
    status: "active", links: [{ specialist: "s3", ended: false }],
  },
  {
    key: "c15", fullName: "ياسين وليد فاروق", phone: "01556667788", dateOfBirth: "2014-08-16",
    gender: "male", isChild: true, guardianName: "وليد فاروق", guardianRelation: "الأب", guardianPhone: "01556667789",
    caseSummary: "صعوبات تعلم في الرياضيات.",
    status: "inactive", links: [{ specialist: "s1", ended: true }],
  },
];

async function main() {
  const url = getDbConnectionStringForScripts();
  assertNeverProduction("db:seed");
  const client = postgres(url, { max: 1, prepare: false });
  const db = createDb(client);
  try {
    // Idempotent per seed data (not merely "some rows exist" — DB tests may
    // have inserted their own fixtures on the test branch).
    const seeded = await db
      .select({ id: specialists.id })
      .from(specialists)
      .where(eq(specialists.name, SPECIALISTS[0].name))
      .limit(1);
    if (seeded.length > 0) {
      console.log("seed skipped: seed data already present");
      return;
    }

    const specialistIds = new Map<string, string>();
    for (const s of SPECIALISTS) {
      const [row] = await db
        .insert(specialists)
        .values({ name: s.name, specialty: s.specialty, phone: s.phone, color: s.color, active: s.active })
        .returning({ id: specialists.id });
      specialistIds.set(s.key, row.id);
    }

    const serviceIds = new Map<string, string>();
    for (const v of SERVICES) {
      const [row] = await db
        .insert(services)
        .values({
          name: v.name,
          category: v.category,
          price: v.price,
          durationMinutes: v.durationMinutes,
          isAssessment: v.isAssessment,
          active: v.active,
        })
        .returning({ id: services.id });
      serviceIds.set(v.key, row.id);
    }

    for (const [specKey, serviceKey, share] of SHARES) {
      await db.insert(specialistServices).values({
        specialistId: specialistIds.get(specKey) as string,
        serviceId: serviceIds.get(serviceKey) as string,
        specialistShare: share,
      });
    }

    // Hours: Saturday(6)..Thursday(4) working, Friday(5) off; Sunday longer day.
    const dayOrder = [6, 0, 1, 2, 3, 4, 5];
    for (const s of SPECIALISTS) {
      if (!s.active) continue;
      for (const day of dayOrder) {
        const off = day === 5;
        await db.insert(specialistHours).values({
          specialistId: specialistIds.get(s.key) as string,
          dayOfWeek: day,
          startTime: off ? null : "10:00",
          endTime: off ? null : day === 0 ? "20:00" : "16:00",
          isDayOff: off,
        });
      }
    }

    const clientIds = new Map<string, string>();
    for (const c of CLIENTS) {
      const [row] = await db
        .insert(clients)
        .values({
          fullName: c.fullName,
          phone: c.phone,
          dateOfBirth: c.dateOfBirth,
          gender: c.gender,
          isChild: c.isChild,
          guardianName: c.guardianName ?? null,
          guardianRelation: c.guardianRelation ?? null,
          guardianPhone: c.guardianPhone ?? null,
          caseSummary: c.caseSummary,
          status: c.status,
        })
        .returning({ id: clients.id });
      clientIds.set(c.key, row.id);
      for (const link of c.links) {
        await db.insert(clientSpecialistLinks).values({
          clientId: row.id,
          specialistId: specialistIds.get(link.specialist) as string,
          endedAt: link.ended ? new Date("2026-07-04T10:00:00Z") : null,
        });
      }
    }

    const relations: Array<[string, string, string]> = [
      ["c1", "c11", "أخت"],
      ["c1", "c12", "الأم"],
      ["c11", "c1", "أخ"],
    ];
    for (const [a, b, type] of relations) {
      await db.insert(clientRelations).values({
        clientId: clientIds.get(a) as string,
        relatedClientId: clientIds.get(b) as string,
        relationType: type,
      });
    }

    await db.insert(settings).values([
      {
        key: "whatsapp_template",
        value:
          "مرحباً {client_name}، معك مركز بوصلة. نطمئن عليك بعد جلستك الأخيرة مع {specialist_name} بتاريخ {last_session_date}. هل تحب نحجز موعدك القادم؟ للتواصل: {center_phone}",
      },
      { key: "followup_delay_days", value: "1" },
      { key: "week_start_day", value: "6" },
      { key: "center_phone", value: "01000001122" },
    ]);

    await db.insert(auditLog).values({
      actorId: null,
      actorLabel: "seed",
      action: "seed.import",
      entity: "system",
      entityId: null,
      summary: { specialists: SPECIALISTS.length, services: SERVICES.length, clients: CLIENTS.length },
    });

    console.log(
      `seed ok: ${SPECIALISTS.length} specialists, ${SERVICES.length} services, ${CLIENTS.length} clients`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error("seed failed:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
