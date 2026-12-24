import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import type {
  DemoAppointment,
  DemoAssessment,
  DemoAudit,
  DemoClient,
  DemoDataset,
  DemoFollowup,
  DemoPayment,
  DemoPayout,
  DemoService,
  DemoSettings,
  DemoSpecialist,
} from "./schema";
import { demoDatasetSchema } from "./schema";

export const DEMO_SEED = 20261224;

/** Deterministic PRNG (Mulberry32) so `npm run demo:seed` is 100% reproducible. */
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeStandardHours(start: string, end: string) {
  // 0=Sun..6=Sat; Friday (5) is day off.
  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    isDayOff: dayOfWeek === 5,
    startTime: dayOfWeek === 5 ? null : start,
    endTime: dayOfWeek === 5 ? null : end,
  }));
}

/**
 * Build a minimal, standards-compliant PDF 1.4 document with ASCII text so
 * browsers render it cleanly inline and magic-byte validation passes.
 */
export function buildSamplePdfBytes(title: string, lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const textOps = [
    "BT",
    "/F1 16 Tf",
    "50 760 Td",
    `(${esc(title)}) Tj`,
    "/F1 11 Tf",
    "0 -28 Td",
    ...lines.flatMap((line) => [`(${esc(line)}) Tj`, "0 -18 Td"]),
    "ET",
  ].join("\n");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(textOps, "utf8")} >>\nstream\n${textOps}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

export function generateDemoDataset(seed: number = DEMO_SEED): DemoDataset {
  const rng = createRng(seed);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]!;

  const services: DemoService[] = [
    { key: "sv-psych", name: "جلسة طب نفسي", category: "طب نفسي", price: "450.00", durationMinutes: 45, isAssessment: false, active: true },
    { key: "sv-intake", name: "كشف وتقييم أولي", category: "طب نفسي", price: "300.00", durationMinutes: 30, isAssessment: false, active: true },
    { key: "sv-behavior", name: "جلسة تعديل سلوك", category: "تعديل سلوك", price: "220.00", durationMinutes: 60, isAssessment: false, active: true },
    { key: "sv-cbt", name: "جلسة علاج معرفي سلوكي", category: "طب نفسي", price: "300.00", durationMinutes: 60, isAssessment: false, active: true },
    { key: "sv-speech", name: "جلسة تخاطب وتنمية مهارات", category: "تعديل سلوك", price: "250.00", durationMinutes: 45, isAssessment: false, active: true },
    { key: "sv-child", name: "جلسة دعم نفسي للأطفال", category: "تعديل سلوك", price: "250.00", durationMinutes: 45, isAssessment: false, active: true },
    { key: "sv-family", name: "جلسة دعم وإرشاد أسري", category: "دعم أسري", price: "350.00", durationMinutes: 60, isAssessment: false, active: true },
    { key: "sv-marital", name: "جلسة علاج زواجي", category: "علاج زواجي", price: "500.00", durationMinutes: 60, isAssessment: false, active: true },
    { key: "sv-iq", name: "اختبار ذكاء (ستانفورد بينيه)", category: "اختبارات", price: "600.00", durationMinutes: 90, isAssessment: true, active: true, lifecycle: "active" },
    { key: "sv-adhd", name: "مقياس تقييم فرط الحركة وتشتت الانتباه", category: "اختبارات", price: "450.00", durationMinutes: 60, isAssessment: true, active: true, lifecycle: "active" },
    { key: "sv-arch-1", name: "تقييم صعوبات تعلم (إصدار سابق)", category: "اختبارات", price: "400.00", durationMinutes: 60, isAssessment: true, active: false, lifecycle: "archived", lifecycleReason: "تم استبداله بالبرنامج الجديد" },
    { key: "sv-trash-1", name: "ورشة جماعية تجريبية ملغاة", category: "دعم أسري", price: "150.00", durationMinutes: 60, isAssessment: false, active: false, lifecycle: "trash", lifecycleReason: "خدمة لم تُفعّل" },
  ];

  // 6 specialists with distinct fixed shares for shared services (e.g. sv-behavior: 130 vs 150)
  const specialists: DemoSpecialist[] = [
    {
      key: "sp-1",
      name: "د. طارق المنشاوي",
      specialty: "طب نفسي",
      phone: "01000000901",
      email: "dr.tariq@bousla.demo",
      color: "#9A7208",
      active: true,
      services: [
        { serviceKey: "sv-psych", specialistShare: "270.00" },
        { serviceKey: "sv-intake", specialistShare: "180.00" },
        { serviceKey: "sv-cbt", specialistShare: "190.00" },
      ],
      hours: makeStandardHours("10:00", "20:00"),
    },
    {
      key: "sp-2",
      name: "أ. ندى العشري",
      specialty: "أخصائية علم نفس إكلينيكي",
      phone: "01000000902",
      email: "nada.elashry@bousla.demo",
      color: "#2563EB",
      active: true,
      services: [
        { serviceKey: "sv-cbt", specialistShare: "170.00" },
        { serviceKey: "sv-behavior", specialistShare: "150.00" },
        { serviceKey: "sv-iq", specialistShare: "320.00" },
      ],
      hours: makeStandardHours("10:00", "20:00"),
    },
    {
      key: "sp-3",
      name: "أ. شريف عبد الباقي",
      specialty: "تعديل سلوك",
      phone: "01000000903",
      email: "sherif.abdelbaki@bousla.demo",
      color: "#0F766E",
      active: true,
      services: [
        { serviceKey: "sv-behavior", specialistShare: "130.00" },
        { serviceKey: "sv-child", specialistShare: "140.00" },
      ],
      hours: makeStandardHours("10:00", "20:00"),
    },
    {
      key: "sp-4",
      name: "أ. رنا الجوهري",
      specialty: "تخاطب وتنمية مهارات",
      phone: "01000000904",
      email: "rana.elgohary@bousla.demo",
      color: "#7C3AED",
      active: true,
      services: [
        { serviceKey: "sv-speech", specialistShare: "145.00" },
        { serviceKey: "sv-child", specialistShare: "150.00" },
      ],
      hours: makeStandardHours("10:00", "19:00"),
    },
    {
      key: "sp-5",
      name: "أ. هالة الشرقاوي",
      specialty: "إرشاد أسري",
      phone: "01000000905",
      email: "hala.elsharkawy@bousla.demo",
      color: "#B45309",
      active: true,
      services: [
        { serviceKey: "sv-family", specialistShare: "200.00" },
        { serviceKey: "sv-marital", specialistShare: "260.00" },
      ],
      hours: makeStandardHours("11:00", "20:00"),
    },
    {
      key: "sp-6",
      name: "د. حاتم السعيد",
      specialty: "علاج زواجي وتقييم نفسي",
      phone: "01000000906",
      email: "dr.hatem@bousla.demo",
      color: "#9F1239",
      active: true,
      services: [
        { serviceKey: "sv-marital", specialistShare: "280.00" },
        { serviceKey: "sv-iq", specialistShare: "350.00" },
        { serviceKey: "sv-adhd", specialistShare: "260.00" },
      ],
      hours: makeStandardHours("11:00", "21:00"),
    },
    {
      key: "sp-arch-1",
      name: "د. هاني عبد المجيد",
      specialty: "استشاري طب نفسي (سابق)",
      phone: "01000000907",
      email: "dr.hany@bousla.demo",
      color: "#64748B",
      active: false,
      lifecycle: "archived",
      lifecycleReason: "انتقل لفرع آخر مع الاحتفاظ بكشف حسابه",
      services: [
        { serviceKey: "sv-psych", specialistShare: "260.00" },
        { serviceKey: "sv-arch-1", specialistShare: "240.00" },
      ],
      hours: makeStandardHours("12:00", "18:00"),
    },
  ];

  // Star Clients A..G
  const starClients: DemoClient[] = [
    {
      key: "cl-star-a",
      fullName: "كريم علاء الدين",
      phone: "01000000001",
      whatsappPhone: "01000000001",
      dateOfBirth: "1994-03-18",
      gender: "male",
      isChild: false,
      caseSummary:
        "رحلة علاجية متكاملة: بدأ بكشف طب نفسي مع د. طارق وجلسات علاج معرفي مع أ. ندى بالتوازي، ثم أجرى اختبار ذكاء وتم تحويل المتابعة السلوكية إلى أ. شريف. تحسن واضح في تنظيم النوم والتركيز.",
      referralSource: "ترشيح طبيب",
      defaultDiscount: "0.00",
      status: "active",
      registeredDaysFromToday: -118,
      careLinks: [
        { specialistKey: "sp-1", startedDaysFromToday: -118, endedDaysFromToday: null },
        { specialistKey: "sp-2", startedDaysFromToday: -110, endedDaysFromToday: -52 },
        { specialistKey: "sp-6", startedDaysFromToday: -70, endedDaysFromToday: -65 },
        { specialistKey: "sp-3", startedDaysFromToday: -50, endedDaysFromToday: null },
      ],
      related: [],
    },
    {
      key: "cl-star-b",
      fullName: "سلمى وائل الشبراوي",
      phone: "01000000002",
      whatsappPhone: "01000000002",
      dateOfBirth: "1998-07-11",
      gender: "female",
      isChild: false,
      caseSummary:
        "أودعت مبلغ 2200 ج.م مقدمًا لخطة جلسات تعديل سلوك، وتستفيد من خصم 20 ج.م لكل جلسة. ملتزمة بالحضور الأسبوعي.",
      referralSource: "فيسبوك",
      defaultDiscount: "20.00",
      discountReason: "خصم التزام بخطة 10 جلسات",
      status: "active",
      registeredDaysFromToday: -35,
      careLinks: [{ specialistKey: "sp-3", startedDaysFromToday: -35, endedDaysFromToday: null }],
      related: [],
    },
    {
      key: "cl-star-c",
      fullName: "مصطفى حامد الزيات",
      phone: "01000000003",
      whatsappPhone: "01000000003",
      dateOfBirth: "1989-11-04",
      gender: "male",
      isChild: false,
      caseSummary:
        "متابعة قلق عام وضغوط عمل. حضر جلسته الأخيرة دون سداد فوري وعليه مديونية مستحقة.",
      referralSource: "صديق",
      defaultDiscount: "0.00",
      status: "active",
      registeredDaysFromToday: -45,
      careLinks: [{ specialistKey: "sp-1", startedDaysFromToday: -45, endedDaysFromToday: null }],
      related: [],
    },
    {
      key: "cl-star-d",
      fullName: "دينا هشام البنا",
      phone: "01000000004",
      whatsappPhone: "01000000004",
      dateOfBirth: "1991-05-22",
      gender: "female",
      isChild: false,
      caseSummary:
        "إرشاد أسري منتظم مع أ. هالة الشرقاوي. لديها رصيد مخصص لجلسات أ. هالة فقط.",
      referralSource: "بحث جوجل",
      defaultDiscount: "0.00",
      status: "active",
      registeredDaysFromToday: -30,
      careLinks: [{ specialistKey: "sp-5", startedDaysFromToday: -30, endedDaysFromToday: null }],
      related: [],
    },
    {
      key: "cl-star-e",
      fullName: "عمر ياسر الجندي",
      phone: "01000000005",
      whatsappPhone: "01000000105",
      dateOfBirth: "2017-09-12",
      gender: "male",
      isChild: true,
      guardianName: "نهى محمود الجندي",
      guardianRelation: "الأم",
      guardianPhone: "01000000105",
      caseSummary:
        "طفل في الصف الثالث الابتدائي، يحضر جلسات تعديل سلوك وتخاطب بعد تقييم فرط الحركة وتشتت الانتباه. استجابة ممتازة لخطة النقاط.",
      referralSource: "المدرسة",
      defaultDiscount: "0.00",
      status: "active",
      registeredDaysFromToday: -65,
      careLinks: [
        { specialistKey: "sp-3", startedDaysFromToday: -65, endedDaysFromToday: null },
        { specialistKey: "sp-4", startedDaysFromToday: -48, endedDaysFromToday: null },
        { specialistKey: "sp-6", startedDaysFromToday: -55, endedDaysFromToday: -50 },
      ],
      related: [],
    },
    {
      key: "cl-star-f",
      fullName: "حسام الدين فوزي",
      phone: "01000000006",
      whatsappPhone: "01000000006",
      dateOfBirth: "1987-02-14",
      gender: "male",
      isChild: false,
      caseSummary:
        "جلسات علاج زواجي بالتوازي مع زوجته ريم عبد الله منصور (ملفان منفصلان ومرتبطان). تقدم جيد في مهارات التواصل.",
      referralSource: "ترشيح أسرة",
      defaultDiscount: "0.00",
      status: "active",
      registeredDaysFromToday: -50,
      careLinks: [{ specialistKey: "sp-6", startedDaysFromToday: -50, endedDaysFromToday: null }],
      related: [{ clientKey: "cl-star-g", relationType: "زوجة" }],
    },
    {
      key: "cl-star-g",
      fullName: "ريم عبد الله منصور",
      phone: "01000000007",
      whatsappPhone: "01000000007",
      dateOfBirth: "1990-08-29",
      gender: "female",
      isChild: false,
      caseSummary:
        "جلسات علاج زواجي ودعم أسري مرتبطة بملف الزوج حسام الدين فوزي. ملتزمة بالتدريبات المنزلية.",
      referralSource: "ترشيح أسرة",
      defaultDiscount: "0.00",
      status: "active",
      registeredDaysFromToday: -50,
      careLinks: [
        { specialistKey: "sp-6", startedDaysFromToday: -50, endedDaysFromToday: null },
        { specialistKey: "sp-5", startedDaysFromToday: -25, endedDaysFromToday: null },
      ],
      related: [{ clientKey: "cl-star-f", relationType: "زوج" }],
    },
    {
      key: "cl-star-heavy",
      fullName: "وليد محمود الشاذلي",
      phone: "01000000008",
      whatsappPhone: "01000000008",
      dateOfBirth: "1986-04-15",
      gender: "male",
      isChild: false,
      caseSummary:
        "عميل طويل الأمد على مدار عامين (أكثر من 1000 حدث في المسار) لاستعراض التجميع الشهري وفلتر النطاق الزمني والأداء العالي.",
      referralSource: "ترشيح طبيب",
      defaultDiscount: "0.00",
      status: "active",
      registeredDaysFromToday: -735,
      careLinks: [
        { specialistKey: "sp-2", startedDaysFromToday: -730, endedDaysFromToday: -400 },
        { specialistKey: "sp-3", startedDaysFromToday: -420, endedDaysFromToday: null },
      ],
      related: [],
      heavyTimeline: {
        monthsSpan: 24,
        attendedSessions: 520,
        paymentsCount: 340,
        noShows: 60,
        cancellations: 60,
        doneFollowups: 60,
        specialistKeys: ["sp-2", "sp-3"],
        serviceKey: "sv-behavior",
      },
    },
    {
      key: "cl-star-empty",
      fullName: "يارا سامي عبد الله",
      phone: "01000000009",
      whatsappPhone: "01000000009",
      dateOfBirth: "1997-09-20",
      gender: "female",
      isChild: false,
      caseSummary: "عميلة مسجلة حديثًا اليوم دون مواعيد أو مدفوعات بعد (حالة البداية الفارغة).",
      referralSource: "بحث جوجل",
      defaultDiscount: "0.00",
      status: "new",
      registeredDaysFromToday: 0,
      careLinks: [],
      related: [],
    },
  ];

  // 33 additional fake Egyptian-style clients (total = 40)
  const EXTRA_PEOPLE: Array<{
    name: string;
    gender: "male" | "female";
    dob: string;
    isChild?: boolean;
    guardian?: string;
    relation?: string;
    status: "new" | "active" | "inactive";
    sp: string;
    sv: string;
    summary: string;
  }> = [
    { name: "يوسف أيمن الشاذلي", gender: "male", dob: "2018-04-10", isChild: true, guardian: "أيمن الشاذلي", relation: "الأب", status: "active", sp: "sp-4", sv: "sv-speech", summary: "تأخر لغوي بسيط وتحسن في مخارج الحروف." },
    { name: "مريم مجدي سليمان", gender: "female", dob: "1996-01-23", status: "active", sp: "sp-2", sv: "sv-cbt", summary: "جلسات علاج معرفي سلوكي لنوبات الهلع." },
    { name: "أحمد فتحي النجار", gender: "male", dob: "1985-10-12", status: "active", sp: "sp-1", sv: "sv-psych", summary: "متابعة دوائية لاضطراب النوم والقلق." },
    { name: "نورهان سامح الديب", gender: "female", dob: "1993-06-05", status: "active", sp: "sp-5", sv: "sv-family", summary: "إرشاد أسري حول تنظيم العلاقة مع الأبناء المراهقين." },
    { name: "زياد تامر غنيم", gender: "male", dob: "2016-11-19", isChild: true, guardian: "مروة غنيم", relation: "الأم", status: "active", sp: "sp-3", sv: "sv-behavior", summary: "نوبات غضب مدرسية، خطة تعزيز إيجابي." },
    { name: "آية عبد الرحمن قنديل", gender: "female", dob: "2000-02-28", status: "active", sp: "sp-2", sv: "sv-cbt", summary: "قلق الامتحانات وتنظيم الوقت الدراسي." },
    { name: "رامي نبيل الخولي", gender: "male", dob: "1988-09-14", status: "active", sp: "sp-1", sv: "sv-psych", summary: "ضغوط مهنية واكتئاب خفيف، استجابة مستقرة." },
    { name: "لينا شريف متولي", gender: "female", dob: "2019-07-03", isChild: true, guardian: "شريف متولي", relation: "الأب", status: "active", sp: "sp-4", sv: "sv-child", summary: "تنمية مهارات اجتماعية وثقة بالنفس." },
    { name: "هشام محمود عفيفي", gender: "male", dob: "1982-12-01", status: "active", sp: "sp-6", sv: "sv-marital", summary: "جلسات تواصل زواجي وإدارة الخلافات." },
    { name: "ندى وليد الشناوي", gender: "female", dob: "1995-04-17", status: "active", sp: "sp-5", sv: "sv-family", summary: "دعم أسري بعد تغيرات أسرية حديثة." },
    { name: "آدم محمد السيسي", gender: "male", dob: "2015-08-25", isChild: true, guardian: "سارة السيسي", relation: "الأم", status: "active", sp: "sp-3", sv: "sv-behavior", summary: "صعوبة الالتزام بالتعليمات، تحسن تدريجي." },
    { name: "ياسمين عادل الجمل", gender: "female", dob: "1997-11-30", status: "active", sp: "sp-2", sv: "sv-behavior", summary: "إدارة التوتر وبناء عادات يومية صحية." },
    { name: "باسم أشرف رزق", gender: "male", dob: "1990-03-09", status: "active", sp: "sp-1", sv: "sv-psych", summary: "متابعة شهرية مستقرة للقلق العام." },
    { name: "ملك إسلام بدوي", gender: "female", dob: "2014-05-14", isChild: true, guardian: "إسلام بدوي", relation: "الأب", status: "active", sp: "sp-4", sv: "sv-child", summary: "خجل اجتماعي ومهارات تفاعل مع الأقران." },
    { name: "خالد جمال الصاوي", gender: "male", dob: "1984-07-21", status: "active", sp: "sp-6", sv: "sv-marital", summary: "علاج زواجي منتظم أسبوعيًا." },
    { name: "فريدة هاني علام", gender: "female", dob: "2018-01-16", isChild: true, guardian: "داليا علام", relation: "الأم", status: "active", sp: "sp-4", sv: "sv-speech", summary: "برنامج تنمية مهارات الانتباه والتخاطب." },
    { name: "عمرو سعيد بدران", gender: "male", dob: "1992-08-08", status: "active", sp: "sp-2", sv: "sv-cbt", summary: "علاج معرفي سلوكي للوسواس الفكري البسيط." },
    { name: "هاجر إبراهيم الطيب", gender: "female", dob: "1986-09-12", status: "active", sp: "sp-5", sv: "sv-family", summary: "جلسات إرشاد تربوي للأم." },
    { name: "سيف الدين حازم", gender: "male", dob: "2017-03-27", isChild: true, guardian: "حازم عبد الله", relation: "الأب", status: "active", sp: "sp-3", sv: "sv-child", summary: "دعم نفسي للأطفال وتفريغ انفعالي." },
    { name: "منة الله كمال", gender: "female", dob: "1999-12-04", status: "active", sp: "sp-1", sv: "sv-intake", summary: "تقييم أولي وتحويل لخطة علاج معرفي." },
    { name: "طارق سمير عبد القادر", gender: "male", dob: "1980-06-15", status: "active", sp: "sp-1", sv: "sv-psych", summary: "متابعة اضطراب مزاج، التزام ممتاز." },
    { name: "جنى معتز الدسوقي", gender: "female", dob: "2016-10-02", isChild: true, guardian: "معتز الدسوقي", relation: "الأب", status: "active", sp: "sp-3", sv: "sv-behavior", summary: "خطة تعديل سلوك وتنظيم وقت المذاكرة." },
    { name: "محمود علاء الجبالي", gender: "male", dob: "1991-01-19", status: "active", sp: "sp-2", sv: "sv-cbt", summary: "تحسين الثقة بالنفس والمهارات الاجتماعية." },
    { name: "إنجي رأفت نصار", gender: "female", dob: "1989-05-06", status: "active", sp: "sp-5", sv: "sv-family", summary: "إرشاد أسري وتنظيم الروتين المنزلي." },
    { name: "مازن وائل خليفة", gender: "male", dob: "2019-02-11", isChild: true, guardian: "نهال خليفة", relation: "الأم", status: "new", sp: "sp-4", sv: "sv-speech", summary: "عميل جديد، تقييم أولي لتأخر النطق." },
    { name: "رنا حسين الشيمي", gender: "female", dob: "1994-10-27", status: "new", sp: "sp-1", sv: "sv-intake", summary: "عميلة جديدة محولة للكشف الأولي." },
    { name: "شادي أيمن فرحات", gender: "male", dob: "1993-04-03", status: "new", sp: "sp-2", sv: "sv-cbt", summary: "بداية جلسات علاج معرفي سلوكي." },
    { name: "تسنيم محمد راشد", gender: "female", dob: "2015-06-22", isChild: true, guardian: "محمد راشد", relation: "الأب", status: "new", sp: "sp-6", sv: "sv-iq", summary: "موعد قادم لإجراء اختبار ذكاء قبل التقديم المدرسي." },
    { name: "وليد عبد العزيز شاهين", gender: "male", dob: "1983-11-18", status: "inactive", sp: "sp-1", sv: "sv-psych", summary: "أنهى خطة المتابعة الأساسية بنجاح قبل شهرين." },
    { name: "عبير مجدي السباعي", gender: "female", dob: "1987-07-09", status: "inactive", sp: "sp-5", sv: "sv-family", summary: "توقفت مؤقتًا بعد تحسن ملحوظ." },
    { name: "عادل محسن الطويل", gender: "male", dob: "1979-12-20", status: "active", sp: "sp-6", sv: "sv-marital", summary: "جلسات إرشاد زواجي، متابعة منتظمة." },
  ];

  const extraClients: DemoClient[] = EXTRA_PEOPLE.map((p, idx) => {
    const num = String(10 + idx).padStart(3, "0");
    const regDays = p.status === "new" ? -(2 + (idx % 6)) : -(20 + Math.floor(rng() * 90));
    return {
      key: `cl-${num}`,
      fullName: p.name,
      phone: `01000000${num}`,
      whatsappPhone: `01000000${num}`,
      dateOfBirth: p.dob,
      gender: p.gender,
      isChild: Boolean(p.isChild),
      guardianName: p.guardian ?? null,
      guardianRelation: p.relation ?? null,
      guardianPhone: p.isChild ? `01000001${num.slice(1)}` : null,
      caseSummary: p.summary,
      referralSource: pick(["فيسبوك", "ترشيح طبيب", "صديق", "بحث جوجل", "المدرسة"] as const),
      defaultDiscount: idx === 1 ? "30.00" : "0.00",
      discountReason: idx === 1 ? "خصم طالب" : null,
      status: p.status,
      registeredDaysFromToday: regDays,
      careLinks: [
        {
          specialistKey: p.sp,
          startedDaysFromToday: regDays,
          endedDaysFromToday: p.status === "inactive" ? -25 : null,
        },
      ],
      related: [],
    };
  });

  const clients: DemoClient[] = [...starClients, ...extraClients];

  // Track occupied (specialist, day, startMin..endMin) to GUARANTEE zero overlap exclusion errors!
  const occupied = new Map<string, Array<[number, number]>>();
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
  };
  const fromMin = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

  function tryBookSlot(
    specialistKey: string,
    daysFromToday: number,
    preferredTime: string,
    durationMinutes: number,
    isActiveSlot: boolean,
  ): string | null {
    if (!isActiveSlot) return preferredTime;
    const key = `${specialistKey}|${daysFromToday}`;
    const list = occupied.get(key) ?? [];
    const prefStart = toMin(preferredTime);
    const candidates = [prefStart, 600, 660, 720, 780, 840, 900, 960, 1020, 1080, 1140];
    for (const start of candidates) {
      const end = start + durationMinutes;
      const clashes = list.some(([s, e]) => start < e && end > s);
      if (!clashes) {
        list.push([start, end]);
        occupied.set(key, list);
        return fromMin(start);
      }
    }
    return null;
  }

  const serviceMap = new Map(services.map((s) => [s.key, s]));
  const appointments: DemoAppointment[] = [];
  const payments: DemoPayment[] = [];
  let apptSeq = 1;
  let paySeq = 1;

  const addPayment = (p: Omit<DemoPayment, "key">) => {
    payments.push({ key: `pay-${String(paySeq++).padStart(4, "0")}`, ...p });
  };
  const addAppt = (
    a: Omit<DemoAppointment, "key" | "durationMinutes" | "time"> & {
      time: string;
      fixedKey?: string;
    },
  ): string | null => {
    const svc = serviceMap.get(a.serviceKey)!;
    const activeSlot = a.status !== "cancelled";
    const slot = tryBookSlot(
      a.specialistKey,
      a.daysFromToday,
      a.time,
      svc.durationMinutes,
      activeSlot,
    );
    if (!slot) return null;
    const key = a.fixedKey ?? `appt-${String(apptSeq++).padStart(4, "0")}`;
    appointments.push({
      key,
      clientKey: a.clientKey,
      specialistKey: a.specialistKey,
      serviceKey: a.serviceKey,
      daysFromToday: a.daysFromToday,
      time: slot,
      durationMinutes: svc.durationMinutes,
      status: a.status,
      discountOverride: a.discountOverride ?? null,
      payNowAmount: a.payNowAmount,
      payNowMethod: a.payNowMethod ?? null,
      recurrenceGroupKey: a.recurrenceGroupKey ?? null,
      notes: a.notes,
      cancelReason: a.cancelReason ?? null,
    });
    return key;
  };

  // =========================================================================
  // 1. STAR CLIENT A (كريم علاء الدين): 24+ events across 4 months
  // =========================================================================
  addPayment({ clientKey: "cl-star-a", amount: "2000.00", method: "instapay", kind: "deposit", daysFromToday: -118, time: "11:00", note: "دفعة مقدمة عند التسجيل" });
  addPayment({ clientKey: "cl-star-a", amount: "2500.00", method: "vodafone_cash", kind: "deposit", daysFromToday: -75, time: "13:00", note: "تجديد الرصيد" });
  addPayment({ clientKey: "cl-star-a", amount: "2200.00", method: "cash", kind: "deposit", daysFromToday: -32, time: "14:00", note: "دفعة نقدية بالاستقبال" });
  addPayment({ clientKey: "cl-star-a", amount: "1200.00", method: "instapay", kind: "deposit", daysFromToday: -6, time: "12:30", note: "دفعة إضافية" });

  // Intake + 6 psychiatry sessions with sp-1
  addAppt({ clientKey: "cl-star-a", specialistKey: "sp-1", serviceKey: "sv-intake", daysFromToday: -117, time: "12:00", status: "attended", notes: "تقييم مبدئي ووضع الخطة العلاجية" });
  for (const d of [-103, -89, -74, -56, -35, -14]) {
    addAppt({ clientKey: "cl-star-a", specialistKey: "sp-1", serviceKey: "sv-psych", daysFromToday: d, time: "12:00", status: "attended", notes: "جلسة متابعة طب نفسي" });
  }
  // 8 CBT sessions with sp-2 (in parallel before transfer at day -52)
  for (const d of [-110, -101, -94, -85, -78, -68, -60, -53]) {
    addAppt({ clientKey: "cl-star-a", specialistKey: "sp-2", serviceKey: "sv-cbt", daysFromToday: d, time: "15:00", status: "attended", notes: "جلسة علاج معرفي سلوكي" });
  }
  // IQ Assessment with sp-6 at day -66
  addAppt({ fixedKey: "appt-star-a-iq", clientKey: "cl-star-a", specialistKey: "sp-6", serviceKey: "sv-iq", daysFromToday: -66, time: "16:00", status: "attended", notes: "تطبيق اختبار ستانفورد بينيه" });
  // 7 behavior sessions with sp-3 after transfer
  for (const d of [-47, -40, -33, -26, -19, -12, -5]) {
    addAppt({ clientKey: "cl-star-a", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: d, time: "17:00", status: "attended", notes: "جلسة تعديل سلوك ومتابعة المهام" });
  }
  // 2 no-shows + 2 cancellations + 1 upcoming scheduled
  addAppt({ clientKey: "cl-star-a", specialistKey: "sp-2", serviceKey: "sv-cbt", daysFromToday: -81, time: "15:00", status: "no_show", notes: "لم يحضر بسبب ظروف عمل طارئة" });
  addAppt({ clientKey: "cl-star-a", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: -22, time: "17:00", status: "no_show", notes: "تغيب دون إخطار مسبق" });
  addAppt({ clientKey: "cl-star-a", specialistKey: "sp-1", serviceKey: "sv-psych", daysFromToday: -45, time: "12:00", status: "cancelled", notes: "", cancelReason: "سفر خارج القاهرة" });
  addAppt({ clientKey: "cl-star-a", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: -9, time: "17:00", status: "cancelled", notes: "", cancelReason: "طلب العميل التأجيل للأسبوع التالي" });
  addAppt({ clientKey: "cl-star-a", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: 3, time: "17:00", status: "scheduled", notes: "جلسة متابعة قادمة" });

  // =========================================================================
  // 2. STAR CLIENT B (سلمى وائل): 2200 deposit, 3 x 220 with 20 EGP discount = 1600 remaining
  // =========================================================================
  addPayment({ clientKey: "cl-star-b", amount: "2200.00", method: "instapay", kind: "deposit", daysFromToday: -28, time: "11:30", note: "إيداع مقدم 10 جلسات تعديل سلوك" });
  addAppt({ clientKey: "cl-star-b", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: -21, time: "14:00", status: "attended", discountOverride: "20.00", notes: "الجلسة الأولى من الخطة" });
  addAppt({ clientKey: "cl-star-b", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: -14, time: "14:00", status: "attended", discountOverride: "20.00", notes: "الجلسة الثانية من الخطة" });
  addAppt({ clientKey: "cl-star-b", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: -7, time: "14:00", status: "attended", discountOverride: "20.00", notes: "الجلسة الثالثة من الخطة" });
  addAppt({ clientKey: "cl-star-b", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: 4, time: "14:00", status: "scheduled", notes: "الجلسة الرابعة المجدولة" });

  // =========================================================================
  // 3. STAR CLIENT C (مصطفى حامد): owes money (-450 EGP negative balance)
  // =========================================================================
  addPayment({ clientKey: "cl-star-c", amount: "300.00", method: "cash", kind: "session_payment", daysFromToday: -42, time: "16:00", note: "سداد الكشف الأولي" });
  addAppt({ clientKey: "cl-star-c", specialistKey: "sp-1", serviceKey: "sv-intake", daysFromToday: -42, time: "16:00", status: "attended", notes: "كشف أولي" });
  addAppt({ clientKey: "cl-star-c", specialistKey: "sp-1", serviceKey: "sv-psych", daysFromToday: -4, time: "16:00", status: "attended", notes: "جلسة طب نفسي — وعد بالسداد في الجلسة القادمة" });
  addAppt({ clientKey: "cl-star-c", specialistKey: "sp-1", serviceKey: "sv-psych", daysFromToday: 5, time: "16:00", status: "scheduled", notes: "متابعة قادمة" });

  // =========================================================================
  // 4. STAR CLIENT D (دينا هشام): restricted deposit 1200 for sp-5, 1 attended (350) -> 850 remaining
  // =========================================================================
  addPayment({ clientKey: "cl-star-d", amount: "1200.00", method: "vodafone_cash", kind: "deposit", restrictedSpecialistKey: "sp-5", daysFromToday: -20, time: "13:00", note: "رصيد مخصص لجلسات أ. هالة الشرقاوي" });
  addAppt({ clientKey: "cl-star-d", specialistKey: "sp-5", serviceKey: "sv-family", daysFromToday: -10, time: "15:00", status: "attended", notes: "جلسة إرشاد أسري — خصم من الرصيد المخصص" });
  addAppt({ clientKey: "cl-star-d", specialistKey: "sp-5", serviceKey: "sv-family", daysFromToday: 2, time: "15:00", status: "scheduled", notes: "جلسة متابعة قادمة" });

  // =========================================================================
  // 5. STAR CLIENT E (عمر ياسر الجندي - child with guardian + ADHD assessment)
  // =========================================================================
  addPayment({ clientKey: "cl-star-e", amount: "1800.00", method: "cash", kind: "deposit", daysFromToday: -60, time: "12:00", note: "دفعة مقدمة من والدة الطفل" });
  addAppt({ fixedKey: "appt-star-e-adhd", clientKey: "cl-star-e", specialistKey: "sp-6", serviceKey: "sv-adhd", daysFromToday: -54, time: "13:00", status: "attended", notes: "تقييم مقياس فرط الحركة وتشتت الانتباه" });
  addAppt({ clientKey: "cl-star-e", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: -40, time: "16:00", status: "attended", notes: "بداية خطة تعديل السلوك" });
  addAppt({ clientKey: "cl-star-e", specialistKey: "sp-4", serviceKey: "sv-speech", daysFromToday: -30, time: "14:00", status: "attended", notes: "جلسة تخاطب وتنمية مهارات" });
  addAppt({ clientKey: "cl-star-e", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: -16, time: "16:00", status: "attended", notes: "متابعة خطة النقاط" });
  addAppt({ clientKey: "cl-star-e", specialistKey: "sp-4", serviceKey: "sv-speech", daysFromToday: -8, time: "14:00", status: "attended", notes: "جلسة تخاطب — تحسن ملحوظ" });

  // =========================================================================
  // 6. STAR CLIENTS F & G (حسام الدين & ريم - linked couple)
  // =========================================================================
  addPayment({ clientKey: "cl-star-f", amount: "1500.00", method: "instapay", kind: "deposit", daysFromToday: -45, time: "17:00", note: "دفعة جلسات العلاج الزواجي" });
  addPayment({ clientKey: "cl-star-g", amount: "1000.00", method: "vodafone_cash", kind: "deposit", daysFromToday: -24, time: "15:00", note: "دفعة جلسات الدعم الأسري" });
  addAppt({ clientKey: "cl-star-f", specialistKey: "sp-6", serviceKey: "sv-marital", daysFromToday: -38, time: "18:00", status: "attended", notes: "الجلسة الأولى علاج زواجي" });
  addAppt({ clientKey: "cl-star-f", specialistKey: "sp-6", serviceKey: "sv-marital", daysFromToday: -17, time: "18:00", status: "attended", notes: "الجلسة الثانية علاج زواجي" });
  addAppt({ clientKey: "cl-star-g", specialistKey: "sp-5", serviceKey: "sv-family", daysFromToday: -15, time: "16:00", status: "attended", notes: "جلسة دعم أسري فردية" });
  addAppt({ clientKey: "cl-star-g", specialistKey: "sp-6", serviceKey: "sv-marital", daysFromToday: 6, time: "18:00", status: "scheduled", notes: "جلسة علاج زواجي قادمة" });

  // =========================================================================
  // 7. TODAY'S APPOINTMENTS (7 appointments in varied states + conflict target + recurring series)
  // =========================================================================
  // Today attended #1 (cash pay-now)
  addAppt({ clientKey: "cl-010", specialistKey: "sp-4", serviceKey: "sv-speech", daysFromToday: 0, time: "10:00", status: "attended", payNowAmount: "250.00", payNowMethod: "cash", notes: "جلسة تخاطب صباحية — تم السداد نقدًا" });
  // Today attended #2 (vodafone_cash pay-now)
  addAppt({ clientKey: "cl-011", specialistKey: "sp-2", serviceKey: "sv-cbt", daysFromToday: 0, time: "11:00", status: "attended", payNowAmount: "270.00", payNowMethod: "vodafone_cash", notes: "جلسة علاج معرفي — سداد فودافون كاش" });
  // Today no_show #3
  addAppt({ clientKey: "cl-014", specialistKey: "sp-3", serviceKey: "sv-behavior", daysFromToday: 0, time: "12:00", status: "no_show", notes: "اعتذر قبل الموعد بربع ساعة" });
  // Today scheduled #4 — LIVE CONFLICT EXAMPLE: د. طارق المنشاوي 16:00-16:45
  addAppt({ fixedKey: "appt-today-conflict", clientKey: "cl-012", specialistKey: "sp-1", serviceKey: "sv-psych", daysFromToday: 0, time: "16:00", status: "scheduled", notes: "موعد متابعة طب نفسي (مثال التعارض المباشر)" });
  // Today scheduled #5 — RECURRING WEEKLY SERIES (4 weeks: today, +7, +14, +21)
  for (const w of [0, 7, 14, 21]) {
    addAppt({
      clientKey: "cl-star-e",
      specialistKey: "sp-3",
      serviceKey: "sv-behavior",
      daysFromToday: w,
      time: "17:00",
      status: "scheduled",
      recurrenceGroupKey: "rec-omar-weekly",
      notes: "جلسة أسبوعية متكررة — خطة تعديل السلوك",
    });
  }
  // Today scheduled #6
  addAppt({ clientKey: "cl-013", specialistKey: "sp-5", serviceKey: "sv-family", daysFromToday: 0, time: "18:00", status: "scheduled", notes: "جلسة إرشاد أسري مسائية" });
  // Today scheduled #7
  addAppt({ clientKey: "cl-star-f", specialistKey: "sp-6", serviceKey: "sv-marital", daysFromToday: 0, time: "19:00", status: "scheduled", notes: "جلسة علاج زواجي مسائية" });

  // Today's extra deposit via InstaPay so Daily Cash shows all 3 methods (cash, vodafone_cash, instapay)
  addPayment({ clientKey: "cl-015", amount: "900.00", method: "instapay", kind: "deposit", daysFromToday: 0, time: "10:45", note: "دفعة مقدمة عبر إنستاباي" });
  addPayment({ clientKey: "cl-016", amount: "450.00", method: "cash", kind: "deposit", daysFromToday: 0, time: "11:40", note: "سداد نقدي بالاستقبال" });

  // =========================================================================
  // 7b. LIFECYCLE STAR EXAMPLES (3 archived clients, 2 trashed, 1 anonymized,
  //     1 voided payment, 1 archived specialist with history, 1 archived service)
  // =========================================================================
  const lifecycleClients: DemoClient[] = [
    {
      key: "cl-arch-1",
      fullName: "حسام الدين إبراهيم (مؤرشف برصيد)",
      phone: "01000000801",
      dateOfBirth: "1989-04-12",
      gender: "male",
      isChild: false,
      caseSummary: "أنهى خطة العلاج مؤقتًا وله رصيد دائن متبقٍ قدره 440 ج.م.",
      referralSource: "الموقع",
      defaultDiscount: "0.00",
      status: "inactive",
      lifecycle: "archived",
      lifecycleReason: "إيقاف مؤقت للسفر مع بقاء الرصيد",
      registeredDaysFromToday: -90,
      careLinks: [{ specialistKey: "sp-arch-1", startedDaysFromToday: -90, endedDaysFromToday: -30 }],
      related: [],
    },
    {
      key: "cl-arch-2",
      fullName: "رانيا سامي الشرقاوي",
      phone: "01000000802",
      dateOfBirth: "1992-09-20",
      gender: "female",
      isChild: false,
      caseSummary: "أكملت جلسات الدعم الأسري بنجاح وتمت أرشفة الملف.",
      referralSource: "ترشيح صديق",
      defaultDiscount: "0.00",
      status: "inactive",
      lifecycle: "archived",
      lifecycleReason: "اكتمال الخطة العلاجية",
      registeredDaysFromToday: -100,
      careLinks: [{ specialistKey: "sp-5", startedDaysFromToday: -100, endedDaysFromToday: -40 }],
      related: [],
    },
    {
      key: "cl-arch-3",
      fullName: "أشرف عادل منصور",
      phone: "01000000803",
      dateOfBirth: "1985-11-05",
      gender: "male",
      isChild: false,
      caseSummary: "توقف عن المتابعة بعد جلستين.",
      referralSource: "فيسبوك",
      defaultDiscount: "0.00",
      status: "inactive",
      lifecycle: "archived",
      lifecycleReason: "عدم استكمال الجلسات",
      registeredDaysFromToday: -80,
      careLinks: [{ specialistKey: "sp-1", startedDaysFromToday: -80, endedDaysFromToday: -45 }],
      related: [],
    },
    {
      key: "cl-trash-empty",
      fullName: "حساب مكرر بدون سجل",
      phone: "01000000804",
      dateOfBirth: null,
      gender: "male",
      isChild: false,
      caseSummary: "تم تسجيله بالخطأ دون أي مواعيد أو مدفوعات.",
      referralSource: null,
      defaultDiscount: "0.00",
      status: "inactive",
      lifecycle: "trash",
      lifecycleReason: "إدخال مكرر بدون سجل",
      registeredDaysFromToday: -5,
      careLinks: [],
      related: [],
    },
    {
      key: "cl-trash-hist",
      fullName: "محمود جلال (محذوف بسجل)",
      phone: "01000000805",
      dateOfBirth: "1991-02-14",
      gender: "male",
      isChild: false,
      caseSummary: "حضر جلسة واحدة ثم نُقل إلى المحذوفات.",
      referralSource: null,
      defaultDiscount: "0.00",
      status: "inactive",
      lifecycle: "trash",
      lifecycleReason: "نقل إلى المحذوفات بناءً على طلب المراجعة",
      registeredDaysFromToday: -40,
      careLinks: [{ specialistKey: "sp-2", startedDaysFromToday: -40, endedDaysFromToday: -25 }],
      related: [],
    },
    {
      key: "cl-anon-1",
      fullName: "عميل سابق تم مسح بياناته",
      phone: "01000000806",
      dateOfBirth: "1990-01-01",
      gender: "female",
      isChild: false,
      caseSummary: "سيتم مسح هذه البيانات تلقائيًا عند التحميل مع الحفاظ على السجل المالي.",
      referralSource: "إحالة",
      defaultDiscount: "0.00",
      status: "inactive",
      lifecycle: "anonymized",
      lifecycleReason: "طلب مسح البيانات الشخصية",
      registeredDaysFromToday: -95,
      careLinks: [{ specialistKey: "sp-arch-1", startedDaysFromToday: -95, endedDaysFromToday: -60 }],
      related: [],
    },
  ];
  clients.push(...lifecycleClients);

  // History for archived/trashed/anonymized clients + archived specialist & service
  addPayment({ clientKey: "cl-arch-1", amount: "890.00", method: "instapay", kind: "deposit", daysFromToday: -75, time: "12:00", note: "دفعة مقدمة قبل الأرشفة" });
  addAppt({ clientKey: "cl-arch-1", specialistKey: "sp-arch-1", serviceKey: "sv-psych", daysFromToday: -70, time: "13:00", status: "attended", notes: "جلسة مع الأخصائي المؤرشف" });
  addPayment({ clientKey: "cl-arch-2", amount: "350.00", method: "cash", kind: "deposit", daysFromToday: -65, time: "12:30", note: "سداد جلسة" });
  addAppt({ clientKey: "cl-arch-2", specialistKey: "sp-5", serviceKey: "sv-family", daysFromToday: -64, time: "14:00", status: "attended", notes: "جلسة إرشاد أسري" });
  addPayment({ clientKey: "cl-trash-hist", amount: "300.00", method: "cash", kind: "deposit", daysFromToday: -32, time: "12:00", note: "سداد جلسة" });
  addAppt({ clientKey: "cl-trash-hist", specialistKey: "sp-2", serviceKey: "sv-cbt", daysFromToday: -30, time: "15:00", status: "attended", notes: "جلسة واحدة" });
  addPayment({ clientKey: "cl-anon-1", amount: "400.00", method: "vodafone_cash", kind: "deposit", daysFromToday: -85, time: "11:00", note: "سداد تقييم" });
  addAppt({ clientKey: "cl-anon-1", specialistKey: "sp-arch-1", serviceKey: "sv-arch-1", daysFromToday: -82, time: "14:00", status: "attended", notes: "تقييم بالخدمة المؤرشفة" });

  // Voided payment on Star Client B (300 EGP instapay voided -> net effect 0, Star Client B stays 1600.00!)
  payments.push({
    key: "pay-void-1",
    clientKey: "cl-star-b",
    amount: "300.00",
    method: "instapay",
    kind: "deposit",
    restrictedSpecialistKey: null,
    daysFromToday: -5,
    time: "14:20",
    note: "دفعة مكررة بالخطأ",
    voidReason: "تكرار إدخال بالخطأ",
  });

  // =========================================================================
  // 8. BACKGROUND HISTORY FOR THE OTHER 33 CLIENTS (4 months history + upcoming)
  // =========================================================================
  const methods = ["cash", "vodafone_cash", "instapay"] as const;
  for (let i = 0; i < EXTRA_PEOPLE.length; i++) {
    const p = EXTRA_PEOPLE[i]!;
    const clientKey = `cl-${String(10 + i).padStart(3, "0")}`;
    const svc = serviceMap.get(p.sv)!;
    const price = Number(svc.price);

    if (p.status === "new") {
      // Book 1 upcoming appointment for new clients
      addAppt({
        clientKey,
        specialistKey: p.sp,
        serviceKey: p.sv,
        daysFromToday: 1 + (i % 5),
        time: `${12 + (i % 6)}:00`,
        status: "scheduled",
        notes: "موعد تقييم أولي",
      });
      continue;
    }

    // Give some clients a deposit, some pay per session, and 5 clients a small debt
    const owesMoney = i === 2 || i === 6 || i === 11 || i === 18 || i === 23;
    const hasBigDeposit = i === 0 || i === 3 || i === 8 || i === 14 || i === 20;
    const sessionCount = p.status === "inactive" ? 2 : 3 + (i % 3);

    if (hasBigDeposit) {
      addPayment({
        clientKey,
        amount: String((price * (sessionCount + 3)).toFixed(2)),
        method: pick(methods),
        kind: "deposit",
        daysFromToday: -(65 + (i % 25)),
        time: "12:00",
        note: "دفعة مقدمة لعدة جلسات",
      });
    } else if (!owesMoney) {
      addPayment({
        clientKey,
        amount: String((price * sessionCount).toFixed(2)),
        method: pick(methods),
        kind: "deposit",
        daysFromToday: -(60 + (i % 20)),
        time: "13:00",
        note: "سداد رصيد الجلسات",
      });
    } else {
      // Pay for all except the last session -> leaves exact 1-session debt
      if (sessionCount > 1) {
        addPayment({
          clientKey,
          amount: String((price * (sessionCount - 1)).toFixed(2)),
          method: pick(methods),
          kind: "deposit",
          daysFromToday: -(55 + (i % 15)),
          time: "13:30",
          note: "دفعة جزئية",
        });
      }
    }

    for (let s = 0; s < sessionCount; s++) {
      const daysAgo = p.status === "inactive" ? 30 + s * 14 : 3 + s * 11 + (i % 4);
      addAppt({
        clientKey,
        specialistKey: p.sp,
        serviceKey: p.sv,
        daysFromToday: -daysAgo,
        time: `${11 + ((i + s) % 7)}:00`,
        status: "attended",
        notes: "جلسة متابعة منتظمة",
      });
    }

    // Add 1 upcoming appointment for half of active clients
    if (p.status === "active" && i % 2 === 0) {
      addAppt({
        clientKey,
        specialistKey: p.sp,
        serviceKey: p.sv,
        daysFromToday: 1 + (i % 12),
        time: `${12 + (i % 6)}:00`,
        status: "scheduled",
        notes: "موعد متابعة مجدول",
      });
    }
  }

  // =========================================================================
  // 9. THIS WEEK'S FOLLOW-UPS (mix of pending, done, no_answer, postponed)
  // =========================================================================
  const followups: DemoFollowup[] = [
    { key: "fu-1", clientKey: "cl-star-a", weekOffset: 0, dueDayInWeek: 1, status: "done", channel: "whatsapp", note: "تم التأكيد على موعد الجلسة القادمة والعميل أبلغ بتحسن النوم.", doneDaysFromToday: -1, doneTime: "13:15" },
    { key: "fu-2", clientKey: "cl-star-b", weekOffset: 0, dueDayInWeek: 2, status: "done", channel: "phone", note: "سلمى ملتزمة بالتمارين الأسبوعية وتم تذكيرها بموعد الأسبوع القادم.", doneDaysFromToday: -1, doneTime: "15:20" },
    { key: "fu-3", clientKey: "cl-star-c", weekOffset: 0, dueDayInWeek: 2, status: "no_answer", channel: "phone", note: "تم الاتصال مرتين ولم يتم الرد — إعادة المحاولة مساءً.", doneDaysFromToday: null, doneTime: null },
    { key: "fu-4", clientKey: "cl-star-d", weekOffset: 0, dueDayInWeek: 3, status: "pending", channel: "", note: "", doneDaysFromToday: null, doneTime: null },
    { key: "fu-5", clientKey: "cl-star-e", weekOffset: 0, dueDayInWeek: 3, status: "done", channel: "whatsapp", note: "تواصلنا مع والدة الطفل وأكدت تحسن الالتزام في المدرسة.", doneDaysFromToday: 0, doneTime: "11:00" },
    { key: "fu-6", clientKey: "cl-star-f", weekOffset: 0, dueDayInWeek: 4, status: "postponed", channel: "whatsapp", note: "طلب التأجيل للتواصل بعد جلسة اليوم.", doneDaysFromToday: null, doneTime: null },
    { key: "fu-7", clientKey: "cl-010", weekOffset: 0, dueDayInWeek: 4, status: "pending", channel: "", note: "", doneDaysFromToday: null, doneTime: null },
    { key: "fu-8", clientKey: "cl-011", weekOffset: 0, dueDayInWeek: 4, status: "pending", channel: "", note: "", doneDaysFromToday: null, doneTime: null },
    { key: "fu-9", clientKey: "cl-012", weekOffset: 0, dueDayInWeek: 5, status: "no_answer", channel: "whatsapp", note: "أُرسلت رسالة واتساب وبانتظار الرد.", doneDaysFromToday: null, doneTime: null },
    { key: "fu-10", clientKey: "cl-015", weekOffset: 0, dueDayInWeek: 5, status: "pending", channel: "", note: "", doneDaysFromToday: null, doneTime: null },
  ];

  // =========================================================================
  // 10. ASSESSMENTS WITH SAMPLE PLACEHOLDER PDF FILES
  // =========================================================================
  const assessments: DemoAssessment[] = [
    {
      key: "as-star-a-iq",
      appointmentKey: "appt-star-a-iq",
      clientKey: "cl-star-a",
      testName: "اختبار ذكاء ستانفورد بينيه (الصورة الخامسة)",
      resultSummary: "نسبة الذكاء الكلية 114 (فوق المتوسط) — نقاط قوة في الاستدلال اللفظي والذاكرة العاملة.",
      reportText:
        "تم تطبيق مقياس ستانفورد بينيه (الصورة الخامسة) في جلسة هادئة مع تعاون كامل من العميل.\n\nالنتائج الرئيسية:\n- الاستدلال اللفظي: 118\n- الاستدلال الكمي: 110\n- الذاكرة العاملة: 115\n- سرعة المعالجة: 108\n\nالتوصيات:\nاستكمال جلسات تعديل السلوك وتنظيم الوقت للاستفادة المثلى من القدرات المعرفية المرتفعة.",
      sampleFileName: "iq-report-karim.pdf",
      displayFileName: "تقرير-اختبار-الذكاء-كريم.pdf",
      fileContentType: "application/pdf",
    },
    {
      key: "as-star-e-adhd",
      appointmentKey: "appt-star-e-adhd",
      clientKey: "cl-star-e",
      testName: "مقياس كونرز لتقييم فرط الحركة وتشتت الانتباه",
      resultSummary: "درجة متوسطة في تشتت الانتباه (T-Score: 64) مع استجابة جيدة للتعزيز السلوكي.",
      reportText:
        "تم تقييم الطفل عمر ياسر الجندي باستخدام مقياس كونرز (نسخة الوالدين والمدرسة) مع ملاحظة إكلينيكية مباشرة.\n\nالخلاصة:\nتشتت انتباه متوسط يظهر أساسًا في المهام الكتابية الطويلة، دون مؤشرات لاندفاعية شديدة.\n\nالتوصيات:\n1. تقسيم المهام الدراسية لفترات 15 دقيقة.\n2. الاستمرار في جلسات تعديل السلوك الأسبوعية.\n3. متابعة دورية مع أخصائية التخاطب وتنمية المهارات.",
      sampleFileName: "adhd-assessment-omar.pdf",
      displayFileName: "تقرير-مقياس-فرط-الحركة-عمر.pdf",
      fileContentType: "application/pdf",
    },
  ];

  // =========================================================================
  // 11. PARTIAL SPECIALIST PAYOUTS (earned, paid, remaining all distinct!)
  // =========================================================================
  const payouts: DemoPayout[] = [
    { key: "po-1", specialistKey: "sp-1", amount: "2400.00", method: "instapay", daysFromToday: -15, time: "18:00", periodFromDays: -60, periodToDays: -16, note: "دفعة مستحقات الشهر الماضي" },
    { key: "po-2", specialistKey: "sp-2", amount: "1800.00", method: "vodafone_cash", daysFromToday: -14, time: "17:30", periodFromDays: -60, periodToDays: -15, note: "تحويل فودافون كاش — دفعة جزئية" },
    { key: "po-3", specialistKey: "sp-3", amount: "1500.00", method: "cash", daysFromToday: -10, time: "19:00", periodFromDays: -45, periodToDays: -11, note: "تسوية جزئية نقدًا" },
    { key: "po-4", specialistKey: "sp-4", amount: "1000.00", method: "instapay", daysFromToday: -12, time: "16:30", periodFromDays: -45, periodToDays: -13, note: "دفعة مستحقات التخاطب" },
    { key: "po-5", specialistKey: "sp-5", amount: "1200.00", method: "vodafone_cash", daysFromToday: -11, time: "17:00", periodFromDays: -45, periodToDays: -12, note: "دفعة مستحقات الإرشاد الأسري" },
    { key: "po-6", specialistKey: "sp-6", amount: "1600.00", method: "instapay", daysFromToday: -9, time: "18:30", periodFromDays: -45, periodToDays: -10, note: "دفعة مستحقات العلاج الزواجي والاختبارات" },
    { key: "po-void-1", specialistKey: "sp-1", amount: "500.00", method: "cash", daysFromToday: -6, time: "19:00", periodFromDays: -30, periodToDays: -7, note: "دفعة مسجلة بالخطأ", voidReason: "خطأ في قيمة الدفعة" },
  ];

  // =========================================================================
  // 12. RECENT AUDIT LOG ENTRIES
  // =========================================================================
  const audit: DemoAudit[] = [
    { daysFromToday: 0, time: "11:42", actorLabel: "الاستقبال (تجريبي)", action: "payment.record", entity: "payment", entityKey: null, summary: { amount: "450.00", method: "cash", kind: "deposit" } },
    { daysFromToday: 0, time: "11:15", actorLabel: "الاستقبال (تجريبي)", action: "attendance.mark", entity: "appointment", entityKey: null, summary: { status: "attended", payNow: "270.00" } },
    { daysFromToday: 0, time: "11:02", actorLabel: "الاستقبال (تجريبي)", action: "followup.update", entity: "followup", entityKey: null, summary: { status: "done", channel: "whatsapp" } },
    { daysFromToday: 0, time: "10:47", actorLabel: "الاستقبال (تجريبي)", action: "payment.record", entity: "payment", entityKey: null, summary: { amount: "900.00", method: "instapay", kind: "deposit" } },
    { daysFromToday: 0, time: "10:12", actorLabel: "الاستقبال (تجريبي)", action: "attendance.mark", entity: "appointment", entityKey: null, summary: { status: "attended", payNow: "250.00" } },
    { daysFromToday: -1, time: "17:30", actorLabel: "الاستقبال (تجريبي)", action: "appointment.create", entity: "appointment", entityKey: "appt-today-conflict", summary: { status: "scheduled" } },
    { daysFromToday: -1, time: "15:22", actorLabel: "الاستقبال (تجريبي)", action: "followup.update", entity: "followup", entityKey: null, summary: { status: "done", channel: "phone" } },
    { daysFromToday: -2, time: "14:10", actorLabel: "الاستقبال (تجريبي)", action: "client.create", entity: "client", entityKey: "cl-034", summary: { status: "new" } },
    { daysFromToday: -4, time: "16:50", actorLabel: "الاستقبال (تجريبي)", action: "attendance.mark", entity: "appointment", entityKey: null, summary: { status: "attended", debt: true } },
    { daysFromToday: -6, time: "12:35", actorLabel: "الاستقبال (تجريبي)", action: "payment.record", entity: "payment", entityKey: null, summary: { amount: "1200.00", method: "instapay", kind: "deposit" } },
    { daysFromToday: -9, time: "18:35", actorLabel: "الاستقبال (تجريبي)", action: "payout.record", entity: "specialist_payout", entityKey: null, summary: { amount: "1600.00", method: "instapay" } },
    { daysFromToday: -10, time: "19:05", actorLabel: "الاستقبال (تجريبي)", action: "payout.record", entity: "specialist_payout", entityKey: null, summary: { amount: "1500.00", method: "cash" } },
    { daysFromToday: -15, time: "18:05", actorLabel: "الاستقبال (تجريبي)", action: "payout.record", entity: "specialist_payout", entityKey: null, summary: { amount: "2400.00", method: "instapay" } },
    { daysFromToday: -20, time: "13:05", actorLabel: "الاستقبال (تجريبي)", action: "payment.record", entity: "payment", entityKey: null, summary: { amount: "1200.00", method: "vodafone_cash", restricted: true } },
    { daysFromToday: -28, time: "11:35", actorLabel: "الاستقبال (تجريبي)", action: "payment.record", entity: "payment", entityKey: null, summary: { amount: "2200.00", method: "instapay", kind: "deposit" } },
    { daysFromToday: -54, time: "14:15", actorLabel: "الاستقبال (تجريبي)", action: "assessment.save", entity: "assessment_report", entityKey: null, summary: { hasFile: true } },
    { daysFromToday: -66, time: "17:40", actorLabel: "الاستقبال (تجريبي)", action: "assessment.save", entity: "assessment_report", entityKey: null, summary: { hasFile: true } },
    { daysFromToday: -70, time: "10:00", actorLabel: "الاستقبال (تجريبي)", action: "settings.update", entity: "settings", entityKey: null, summary: { keys: ["whatsapp_template", "followup_delay_days"] } },
  ];

  const settings: DemoSettings = {
    center_name: "مركز بوصلة للطب النفسي وتعديل السلوك (نسخة تجريبية)",
    center_phone: "01000000000",
    followup_delay_days: "1",
    whatsapp_template:
      "أهلاً {client_name}، نطمئن عليك من مركز بوصلة بعد جلستك مع {specialist_name} بتاريخ {last_session_date}. يسعدنا تواصلك معنا لأي استفسار على {center_phone}.",
  };

  return demoDatasetSchema.parse({
    specialists,
    services,
    clients,
    appointments,
    payments,
    followups,
    assessments,
    payouts,
    audit,
    settings,
  });
}

export function writeDemoJsonFiles(
  targetDir: string = resolve(process.cwd(), "data/demo"),
  seed: number = DEMO_SEED,
): DemoDataset {
  const dataset = generateDemoDataset(seed);
  mkdirSync(targetDir, { recursive: true });
  const filesDir = join(targetDir, "files");
  mkdirSync(filesDir, { recursive: true });

  const writeJson = (name: string, data: unknown) => {
    writeFileSync(join(targetDir, name), `${JSON.stringify(data, null, 2)}\n`, "utf8");
  };

  writeJson("specialists.json", dataset.specialists);
  writeJson("services.json", dataset.services);
  writeJson("clients.json", dataset.clients);
  writeJson("appointments.json", dataset.appointments);
  writeJson("payments.json", dataset.payments);
  writeJson("followups.json", dataset.followups);
  writeJson("assessments.json", dataset.assessments);
  writeJson("payouts.json", dataset.payouts);
  writeJson("audit.json", dataset.audit);
  writeJson("settings.json", dataset.settings);

  // Write valid placeholder PDF assessment reports
  writeFileSync(
    join(filesDir, "iq-report-karim.pdf"),
    buildSamplePdfBytes("Bousla Center - DEMO IQ Assessment Report", [
      "DEMO PLACEHOLDER FILE - FAKE DATA ONLY",
      "Client: Karim Alaa El-Din (Demo Star Client A)",
      "Test: Stanford-Binet Intelligence Scales (5th Edition)",
      "Full Scale IQ: 114 (High Average)",
      "Verbal Reasoning: 118 | Quantitative: 110 | Working Memory: 115",
      "Processing Speed: 108",
      "Recommendation: Continue behavioral follow-up and sleep routine.",
    ]),
  );

  writeFileSync(
    join(filesDir, "adhd-assessment-omar.pdf"),
    buildSamplePdfBytes("Bousla Center - DEMO ADHD Assessment Report", [
      "DEMO PLACEHOLDER FILE - FAKE DATA ONLY",
      "Client: Omar Yasser El-Gendy (Demo Star Client E - Child)",
      "Test: Conners Rating Scale (Parent & Teacher Forms)",
      "Inattention T-Score: 64 (Moderate)",
      "Hyperactivity/Impulsivity: Mild",
      "Recommendation: Weekly behavior sessions + 15-minute study blocks.",
    ]),
  );

  return dataset;
}
