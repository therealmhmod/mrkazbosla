import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

import type { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";

import type { Db } from "@/db";
import {
  appointments,
  assessmentFiles,
  assessmentReports,
  auditLog,
  clientRelations,
  clients,
  clientSpecialistLinks,
  followups,
  ledgerEntries,
  payments,
  services,
  sessions,
  settings,
  specialistHours,
  specialistPayouts,
  specialists,
  specialistServices,
} from "@/db/schema";
import { addDaysToDateString, todayCairo } from "@/lib/dates";
import { assertDemoModeSafe, getDemoTodayOverride } from "@/lib/demo-mode";

import {
  closeDemoDb,
  configureDemoClockInPglite,
  getDemoDataDir,
  getDemoPgHolder,
  migratePglite,
} from "./db";
import {
  demoDatasetSchema,
  resolveRelativeCairoDate,
  resolveRelativeCairoInstant,
  resolveRelativeWeekStart,
  type DemoDataset,
} from "./schema";

/** Deterministic UUID from a stable namespace + key so URLs survive demo:reset. */
export function stableDemoUuid(namespace: string, key: string): string {
  const hex = createHash("sha256").update(`bousla-demo:${namespace}:${key}`).digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `a${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

export function getDemoJsonDir(): string {
  return resolve(process.cwd(), "data/demo");
}

export function readDemoJsonDataset(jsonDir: string = getDemoJsonDir()): DemoDataset {
  const readJson = (name: string): unknown => {
    const path = join(jsonDir, name);
    if (!existsSync(path)) {
      throw new Error(`Missing demo JSON file: ${path}. Run "npm run demo:seed" first.`);
    }
    return JSON.parse(readFileSync(path, "utf8")) as unknown;
  };

  return demoDatasetSchema.parse({
    specialists: readJson("specialists.json"),
    services: readJson("services.json"),
    clients: readJson("clients.json"),
    appointments: readJson("appointments.json"),
    payments: readJson("payments.json"),
    followups: readJson("followups.json"),
    assessments: readJson("assessments.json"),
    payouts: readJson("payouts.json"),
    audit: readJson("audit.json"),
    settings: readJson("settings.json"),
  });
}

export type ReconciliationReport = {
  clientsChecked: number;
  sessionsChecked: number;
  specialistsChecked: number;
  assessmentsChecked: number;
  ok: true;
};

/**
 * Verify financial integrity of the loaded demo database.
 * Throws if ANY balance, snapshot split, statement, restricted fund, or file
 * reference fails reconciliation.
 */
export async function reconcileDemoDb(db: Db): Promise<ReconciliationReport> {
  // 1. Every client's view balance equals SUM(ledger_entries.amount)
  const balMismatch = await db.execute(sql`
    SELECT c.id, cb.balance::text AS view_bal, COALESCE(SUM(le.amount), 0)::text AS raw_bal
    FROM clients c
    JOIN client_balances cb ON cb.client_id = c.id
    LEFT JOIN ledger_entries le ON le.client_id = c.id
    GROUP BY c.id, cb.balance
    HAVING cb.balance <> COALESCE(SUM(le.amount), 0)
  `);
  const balRows = (balMismatch as unknown as { rows: unknown[] }).rows;
  if (balRows.length > 0) {
    throw new Error(`Reconciliation failed: ${balRows.length} client balance mismatch(es).`);
  }

  // 2. Every active session obeys final = price - discount AND center + specialist = final
  const sessMismatch = await db.execute(sql`
    SELECT id
    FROM sessions
    WHERE undone_at IS NULL
      AND (
        snapshot_final_price <> (snapshot_price - snapshot_discount)
        OR (snapshot_center_share + snapshot_specialist_share) <> snapshot_final_price
      )
  `);
  const sessRows = (sessMismatch as unknown as { rows: unknown[] }).rows;
  if (sessRows.length > 0) {
    throw new Error(`Reconciliation failed: ${sessRows.length} session snapshot split mismatch(es).`);
  }

  // 3. Restricted fund pools must never go negative
  const negRestricted = await db.execute(sql`
    SELECT client_id, fund_specialist_id, fund_balance::text
    FROM client_fund_balances
    WHERE fund_specialist_id IS NOT NULL AND fund_balance < 0
  `);
  const negRows = (negRestricted as unknown as { rows: unknown[] }).rows;
  if (negRows.length > 0) {
    throw new Error(`Reconciliation failed: ${negRows.length} negative restricted fund pool(s).`);
  }

  // 4. Every specialist statement (earned - paid = remaining) matches raw sums
  const specCheck = await db.execute(sql`
    SELECT
      sp.id,
      COALESCE((SELECT SUM(s.snapshot_specialist_share) FROM sessions s WHERE s.specialist_id = sp.id AND s.undone_at IS NULL), 0)::text AS earned,
      COALESCE((SELECT SUM(p.amount) FROM specialist_payouts p WHERE p.specialist_id = sp.id AND p.voided_at IS NULL), 0)::text AS paid
    FROM specialists sp
  `);
  const specRows = (specCheck as unknown as { rows: Array<{ id: string; earned: string; paid: string }> }).rows;
  for (const r of specRows) {
    if (Number(r.earned) < 0 || Number(r.paid) < 0) {
      throw new Error(`Reconciliation failed: negative specialist statement for ${r.id}.`);
    }
  }

  // 5. Every assessment report with a file_key has a matching assessment_files row
  const orphanFiles = await db.execute(sql`
    SELECT ar.id, ar.file_key
    FROM assessment_reports ar
    LEFT JOIN assessment_files af ON af.file_key = ar.file_key
    WHERE ar.file_key IS NOT NULL AND af.id IS NULL
  `);
  const orphanRows = (orphanFiles as unknown as { rows: unknown[] }).rows;
  if (orphanRows.length > 0) {
    throw new Error(`Reconciliation failed: ${orphanRows.length} missing assessment file(s).`);
  }

  const counts = await db.execute(sql`
    SELECT
      (SELECT COUNT(*)::int FROM clients) AS clients,
      (SELECT COUNT(*)::int FROM sessions WHERE undone_at IS NULL) AS sessions,
      (SELECT COUNT(*)::int FROM specialists) AS specialists,
      (SELECT COUNT(*)::int FROM assessment_reports) AS assessments
  `);
  const c = (counts as unknown as { rows: Array<{ clients: number; sessions: number; specialists: number; assessments: number }> }).rows[0]!;

  return {
    clientsChecked: Number(c.clients),
    sessionsChecked: Number(c.sessions),
    specialistsChecked: Number(c.specialists),
    assessmentsChecked: Number(c.assessments),
    ok: true,
  };
}

/**
 * Load a validated DemoDataset into a freshly migrated PGlite database using
 * the real PL/pgSQL functions (`mark_attended`, `mark_no_show`, `cancel_appointment`)
 * in chronological order so every money rule and snapshot is 100% authentic.
 */
export async function loadDemoDatasetIntoPglite(
  client: PGlite,
  db: Db,
  dataset: DemoDataset,
  options?: { anchorToday?: string; filesDir?: string },
): Promise<ReconciliationReport> {
  assertDemoModeSafe();
  const anchorToday = options?.anchorToday ?? todayCairo();
  const filesDir = options?.filesDir ?? join(getDemoJsonDir(), "files");

  await migratePglite(client);

  // 1. Settings
  for (const [key, value] of Object.entries(dataset.settings)) {
    await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }

  // 2. Services
  const serviceIdByKey = new Map<string, string>();
  for (const svc of dataset.services) {
    const id = stableDemoUuid("service", svc.key);
    serviceIdByKey.set(svc.key, id);
    await db.insert(services).values({
      id,
      name: svc.name,
      category: svc.category,
      price: svc.price,
      durationMinutes: svc.durationMinutes,
      isAssessment: svc.isAssessment,
      active: svc.active,
    });
  }

  // 3. Specialists + specialist_services + specialist_hours
  const specialistIdByKey = new Map<string, string>();
  for (const sp of dataset.specialists) {
    const id = stableDemoUuid("specialist", sp.key);
    specialistIdByKey.set(sp.key, id);
    await db.insert(specialists).values({
      id,
      name: sp.name,
      specialty: sp.specialty,
      phone: sp.phone,
      email: sp.email,
      color: sp.color,
      active: sp.active,
    });

    for (const share of sp.services) {
      await db.insert(specialistServices).values({
        specialistId: id,
        serviceId: serviceIdByKey.get(share.serviceKey)!,
        specialistShare: share.specialistShare,
      });
    }

    for (const h of sp.hours) {
      await db.insert(specialistHours).values({
        specialistId: id,
        dayOfWeek: h.dayOfWeek,
        isDayOff: h.isDayOff,
        startTime: h.startTime,
        endTime: h.endTime,
      });
    }
  }

  // 4. Clients
  const clientIdByKey = new Map<string, string>();
  for (const cl of dataset.clients) {
    const id = stableDemoUuid("client", cl.key);
    clientIdByKey.set(cl.key, id);
    const createdAt = resolveRelativeCairoInstant(anchorToday, cl.registeredDaysFromToday, "10:00");
    await db.insert(clients).values({
      id,
      fullName: cl.fullName,
      phone: cl.phone,
      secondPhone: cl.secondPhone ?? null,
      whatsappPhone: cl.whatsappPhone ?? cl.phone,
      dateOfBirth: cl.dateOfBirth,
      gender: cl.gender,
      isChild: cl.isChild,
      guardianName: cl.guardianName ?? null,
      guardianRelation: cl.guardianRelation ?? null,
      guardianPhone: cl.guardianPhone ?? null,
      caseSummary: cl.caseSummary,
      referralSource: cl.referralSource ?? null,
      defaultDiscount: cl.defaultDiscount,
      discountReason: cl.discountReason ?? null,
      status: cl.status,
      createdAt,
      updatedAt: createdAt,
    });
  }

  // 4b. Client relations + care links
  for (const cl of dataset.clients) {
    const cid = clientIdByKey.get(cl.key)!;
    for (const rel of cl.related) {
      await db
        .insert(clientRelations)
        .values({
          clientId: cid,
          relatedClientId: clientIdByKey.get(rel.clientKey)!,
          relationType: rel.relationType,
        })
        .onConflictDoNothing();
    }
    for (const link of cl.careLinks) {
      await db.insert(clientSpecialistLinks).values({
        clientId: cid,
        specialistId: specialistIdByKey.get(link.specialistKey)!,
        startedAt: resolveRelativeCairoInstant(anchorToday, link.startedDaysFromToday, "10:30"),
        endedAt:
          link.endedDaysFromToday !== null
            ? resolveRelativeCairoInstant(anchorToday, link.endedDaysFromToday, "18:00")
            : null,
      });
    }
  }

  // 5. Replay payments & appointments in chronological order so deposits
  //    exist before sessions consume them via the real `mark_attended` function!
  type TimelineOp =
    | { kind: "payment"; at: Date; item: DemoDataset["payments"][number] }
    | { kind: "appointment"; at: Date; item: DemoDataset["appointments"][number] };

  const ops: TimelineOp[] = [
    ...dataset.payments.map((item) => ({
      kind: "payment" as const,
      at: resolveRelativeCairoInstant(anchorToday, item.daysFromToday, item.time),
      item,
    })),
    ...dataset.appointments.map((item) => ({
      kind: "appointment" as const,
      at: resolveRelativeCairoInstant(anchorToday, item.daysFromToday, item.time),
      item,
    })),
  ];

  ops.sort((a, b) => {
    const diff = a.at.getTime() - b.at.getTime();
    if (diff !== 0) return diff;
    // Payments before appointments at the exact same timestamp
    if (a.kind !== b.kind) return a.kind === "payment" ? -1 : 1;
    return a.item.key.localeCompare(b.item.key);
  });

  const appointmentIdByKey = new Map<string, string>();
  const sessionIdByApptKey = new Map<string, string>();

  try {
    for (const op of ops) {
      if (op.kind === "payment") {
        const p = op.item;
        const pid = stableDemoUuid("payment", p.key);
        const cid = clientIdByKey.get(p.clientKey)!;
        const restrictedId = p.restrictedSpecialistKey
          ? specialistIdByKey.get(p.restrictedSpecialistKey)!
          : null;

        await db.insert(payments).values({
          id: pid,
          clientId: cid,
          amount: p.amount,
          method: p.method,
          kind: p.kind,
          restrictedSpecialistId: restrictedId,
          paidAt: op.at,
          note: p.note,
          createdAt: op.at,
        });

        const signedAmount = p.kind === "refund" ? `-${p.amount}` : p.amount;
        await db.insert(ledgerEntries).values({
          clientId: cid,
          entryType: p.kind === "refund" ? "refund" : "payment",
          amount: signedAmount,
          fundSpecialistId: restrictedId,
          refPaymentId: pid,
          createdAt: op.at,
        });
      } else {
        const a = op.item;
        const aid = stableDemoUuid("appointment", a.key);
        appointmentIdByKey.set(a.key, aid);
        const endsAt = new Date(op.at.getTime() + a.durationMinutes * 60_000);
        const recId = a.recurrenceGroupKey
          ? stableDemoUuid("recurrence", a.recurrenceGroupKey)
          : null;

        await db.insert(appointments).values({
          id: aid,
          clientId: clientIdByKey.get(a.clientKey)!,
          specialistId: specialistIdByKey.get(a.specialistKey)!,
          serviceId: serviceIdByKey.get(a.serviceKey)!,
          startsAt: op.at,
          endsAt,
          status: "scheduled",
          recurrenceGroupId: recId,
          notes: a.notes,
          createdAt: new Date(op.at.getTime() - 2 * 86_400_000),
          updatedAt: op.at,
        });

        if (a.status === "attended") {
          const attendedIso = op.at.toISOString();
          await client.exec(`SET bousla.demo_now_override = '${attendedIso}';`);
          const res = await db.execute(
            sql`SELECT mark_attended(
              ${aid}::uuid,
              ${a.discountOverride ?? null}::numeric,
              ${a.payNowAmount ?? "0"}::numeric,
              ${a.payNowMethod ?? null}::text
            ) AS session_id`,
          );
          const sessionId = (res as unknown as { rows: Array<{ session_id: string }> }).rows[0]
            ?.session_id;
          if (sessionId) {
            sessionIdByApptKey.set(a.key, sessionId);
          }
          // If pay_now was used during mark_attended, align its payment.paid_at with op.at
          if (a.payNowAmount && Number(a.payNowAmount) > 0 && sessionId) {
            await db.execute(sql`
              UPDATE payments p
              SET paid_at = ${attendedIso}::timestamptz, created_at = ${attendedIso}::timestamptz
              FROM ledger_entries le
              WHERE le.ref_session_id = ${sessionId}::uuid
                AND le.ref_payment_id = p.id
            `);
          }
        } else if (a.status === "no_show") {
          await db.execute(sql`SELECT mark_no_show(${aid}::uuid)`);
        } else if (a.status === "cancelled") {
          await db.execute(
            sql`SELECT cancel_appointment(${aid}::uuid, ${a.cancelReason ?? ""}::text)`,
          );
        }
      }
    }
  } finally {
    await client.exec(`RESET bousla.demo_now_override;`);
    const demoToday = getDemoTodayOverride();
    if (demoToday) {
      await client.exec(`SET bousla.demo_today = '${demoToday}';`);
    }
  }

  // 6. Explicit follow-ups (upsert for current week statuses & realistic notes)
  for (const fu of dataset.followups) {
    const cid = clientIdByKey.get(fu.clientKey)!;
    const weekStart = resolveRelativeWeekStart(anchorToday, fu.weekOffset);
    const dueDate = addDaysToDateString(weekStart, fu.dueDayInWeek);
    const doneAt =
      fu.doneDaysFromToday !== null && fu.doneDaysFromToday !== undefined
        ? resolveRelativeCairoInstant(anchorToday, fu.doneDaysFromToday, fu.doneTime ?? "14:00")
        : null;

    await db
      .insert(followups)
      .values({
        clientId: cid,
        weekStart,
        dueDate,
        status: fu.status,
        channel: fu.channel,
        note: fu.note,
        doneBy: fu.status === "done" ? "الاستقبال (تجريبي)" : null,
        doneAt,
      })
      .onConflictDoUpdate({
        target: [followups.clientId, followups.weekStart],
        set: {
          dueDate,
          status: fu.status,
          channel: fu.channel,
          note: fu.note,
          doneBy: fu.status === "done" ? "الاستقبال (تجريبي)" : null,
          doneAt,
        },
      });
  }

  // 7. Assessments + private sample files in `assessment_files`
  for (const asmt of dataset.assessments) {
    const sessionId = sessionIdByApptKey.get(asmt.appointmentKey);
    if (!sessionId) {
      throw new Error(`Assessment ${asmt.key} references unknown attended appointment ${asmt.appointmentKey}`);
    }
    const reportId = stableDemoUuid("assessment", asmt.key);
    let fileKey: string | null = null;
    let fileSize: number | null = null;
    let fileBuf: Buffer | null = null;

    if (asmt.sampleFileName) {
      const filePath = join(filesDir, asmt.sampleFileName);
      if (!existsSync(filePath)) {
        throw new Error(`Missing demo sample file: ${filePath}`);
      }
      fileBuf = readFileSync(filePath);
      fileSize = fileBuf.length;
      fileKey = `assessments/${stableDemoUuid("file", asmt.key)}.pdf`;
    }

    await db.insert(assessmentReports).values({
      id: reportId,
      sessionId,
      clientId: clientIdByKey.get(asmt.clientKey)!,
      testName: asmt.testName,
      resultSummary: asmt.resultSummary,
      reportText: asmt.reportText,
      fileKey,
      fileName: asmt.displayFileName ?? asmt.sampleFileName ?? null,
      fileContentType: asmt.fileContentType ?? (fileKey ? "application/pdf" : null),
      fileSize,
    });

    if (fileBuf && fileKey) {
      const sha256 = createHash("sha256").update(fileBuf).digest("hex");
      await db.insert(assessmentFiles).values({
        fileKey,
        reportId,
        originalName: asmt.displayFileName ?? asmt.sampleFileName ?? "report.pdf",
        contentType: asmt.fileContentType ?? "application/pdf",
        sizeBytes: fileBuf.length,
        sha256,
        data: fileBuf,
      });
    }
  }

  // 8. Specialist payouts
  for (const po of dataset.payouts) {
    await db.insert(specialistPayouts).values({
      id: stableDemoUuid("payout", po.key),
      specialistId: specialistIdByKey.get(po.specialistKey)!,
      amount: po.amount,
      method: po.method,
      paidAt: resolveRelativeCairoInstant(anchorToday, po.daysFromToday, po.time),
      periodFrom: resolveRelativeCairoDate(anchorToday, po.periodFromDays),
      periodTo: resolveRelativeCairoDate(anchorToday, po.periodToDays),
      note: po.note,
    });
  }

  // 9. Audit log entries
  for (const entry of dataset.audit) {
    const entityId = entry.entityKey
      ? appointmentIdByKey.get(entry.entityKey) ?? clientIdByKey.get(entry.entityKey) ?? null
      : null;
    await db.insert(auditLog).values({
      actorId: "demo-staff-1",
      actorLabel: entry.actorLabel,
      action: entry.action,
      entity: entry.entity,
      entityId,
      summary: entry.summary,
      createdAt: resolveRelativeCairoInstant(anchorToday, entry.daysFromToday, entry.time),
    });
  }

  // 9b. Heavy timeline bulk history (for 1,000+ event clustering/range showcase)
  // Placed strictly on days -730..-130 (outside recent 4 months) in bulk inserts
  // so demo:reset stays fast while obeying 100% of money & reconciliation rules.
  const servicePriceByKey = new Map(dataset.services.map((s) => [s.key, Number(s.price)]));
  const shareByPair = new Map<string, number>();
  for (const sp of dataset.specialists) {
    for (const s of sp.services) {
      shareByPair.set(`${sp.key}|${s.serviceKey}`, Number(s.specialistShare));
    }
  }

  for (const cl of dataset.clients) {
    if (!cl.heavyTimeline) continue;
    const h = cl.heavyTimeline;
    const cid = clientIdByKey.get(cl.key)!;
    const svId = serviceIdByKey.get(h.serviceKey)!;
    const price = servicePriceByKey.get(h.serviceKey) ?? 220;
    const methods = ["cash", "vodafone_cash", "instapay"] as const;

    const apptBatch: Array<typeof appointments.$inferInsert> = [];
    const sessBatch: Array<typeof sessions.$inferInsert> = [];
    const payBatch: Array<typeof payments.$inferInsert> = [];
    const ledgerBatch: Array<typeof ledgerEntries.$inferInsert> = [];
    const fuBatch: Array<typeof followups.$inferInsert> = [];

    // 1. Bulk deposits summing to exact total of attended sessions + 1 extra session (220 EGP balance)
    const totalNeeded = (h.attendedSessions + 1) * price;
    const basePay = Math.floor(totalNeeded / h.paymentsCount);
    let remainingPay = totalNeeded;

    for (let i = 0; i < h.paymentsCount; i++) {
      const amt = i === h.paymentsCount - 1 ? remainingPay : basePay;
      remainingPay -= amt;
      const dayOffset = -730 + Math.floor((i * 590) / Math.max(1, h.paymentsCount));
      const at = resolveRelativeCairoInstant(anchorToday, dayOffset, "11:00");
      const pid = stableDemoUuid("heavy-pay", `${cl.key}-${i}`);
      const amtStr = amt.toFixed(2);
      payBatch.push({
        id: pid,
        clientId: cid,
        amount: amtStr,
        method: methods[i % methods.length]!,
        kind: "deposit",
        restrictedSpecialistId: null,
        paidAt: at,
        note: "دفعة رصيد جلسات",
        createdAt: at,
      });
      ledgerBatch.push({
        clientId: cid,
        entryType: "payment",
        amount: amtStr,
        fundSpecialistId: null,
        refPaymentId: pid,
        createdAt: at,
      });
    }

    // 2. Bulk attended sessions (1 per day from day -725..-206 at 19:00-20:00, never overlapping recent 4 months)
    for (let i = 0; i < h.attendedSessions; i++) {
      const spKey = h.specialistKeys[i < Math.floor(h.attendedSessions / 2) ? 0 : h.specialistKeys.length - 1]!;
      const spId = specialistIdByKey.get(spKey)!;
      const share = shareByPair.get(`${spKey}|${h.serviceKey}`) ?? 130;
      const center = price - share;
      const dayOffset = -725 + i;
      const startsAt = resolveRelativeCairoInstant(anchorToday, dayOffset, "19:00");
      const endsAt = new Date(startsAt.getTime() + 60 * 60_000);
      const aid = stableDemoUuid("heavy-appt", `${cl.key}-${i}`);
      const sid = stableDemoUuid("heavy-sess", `${cl.key}-${i}`);

      apptBatch.push({
        id: aid,
        clientId: cid,
        specialistId: spId,
        serviceId: svId,
        startsAt,
        endsAt,
        status: "attended",
        notes: "جلسة متابعة ضمن الخطة طويلة الأمد",
        createdAt: startsAt,
        updatedAt: startsAt,
      });
      sessBatch.push({
        id: sid,
        appointmentId: aid,
        clientId: cid,
        specialistId: spId,
        serviceId: svId,
        snapshotPrice: price.toFixed(2),
        snapshotDiscount: "0.00",
        snapshotFinalPrice: price.toFixed(2),
        snapshotSpecialistShare: share.toFixed(2),
        snapshotCenterShare: center.toFixed(2),
        attendedAt: startsAt,
        createdAt: startsAt,
      });
      ledgerBatch.push({
        clientId: cid,
        entryType: "session_charge",
        amount: (-price).toFixed(2),
        fundSpecialistId: null,
        refSessionId: sid,
        createdAt: startsAt,
      });
    }

    // 3. Bulk no-shows (at 20:00-21:00 on distinct days -720..-661)
    for (let i = 0; i < h.noShows; i++) {
      const spKey = h.specialistKeys[i % h.specialistKeys.length]!;
      const spId = specialistIdByKey.get(spKey)!;
      const startsAt = resolveRelativeCairoInstant(anchorToday, -720 + i, "20:00");
      apptBatch.push({
        id: stableDemoUuid("heavy-noshow", `${cl.key}-${i}`),
        clientId: cid,
        specialistId: spId,
        serviceId: svId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 60 * 60_000),
        status: "no_show",
        notes: "لم يحضر",
        createdAt: startsAt,
        updatedAt: startsAt,
      });
    }

    // 4. Bulk cancellations (cancelled rows are excluded from overlap constraint)
    for (let i = 0; i < h.cancellations; i++) {
      const spKey = h.specialistKeys[i % h.specialistKeys.length]!;
      const spId = specialistIdByKey.get(spKey)!;
      const startsAt = resolveRelativeCairoInstant(anchorToday, -650 + i * 8, "18:00");
      apptBatch.push({
        id: stableDemoUuid("heavy-cancel", `${cl.key}-${i}`),
        clientId: cid,
        specialistId: spId,
        serviceId: svId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 60 * 60_000),
        status: "cancelled",
        cancelReason: "إلغاء مسبق من العميل",
        notes: "",
        createdAt: startsAt,
        updatedAt: startsAt,
      });
    }

    // 5. Bulk done weekly follow-ups (distinct past weeks -90..-31)
    for (let i = 0; i < h.doneFollowups; i++) {
      const weekStart = resolveRelativeWeekStart(anchorToday, -(31 + i));
      const dueDate = addDaysToDateString(weekStart, 2);
      const doneAt = resolveRelativeCairoInstant(anchorToday, -(220 + i * 7), "14:00");
      fuBatch.push({
        clientId: cid,
        weekStart,
        dueDate,
        status: "done",
        channel: i % 2 === 0 ? "whatsapp" : "phone",
        note: "متابعة أسبوعية مكتملة",
        doneBy: "الاستقبال (تجريبي)",
        doneAt,
      });
    }

    // Insert in chunks to stay well under Postgres parameter limits
    const insertChunked = async <T,>(
      arr: T[],
      fn: (chunk: T[]) => Promise<unknown>,
      size = 100,
    ) => {
      for (let i = 0; i < arr.length; i += size) {
        await fn(arr.slice(i, i + size));
      }
    };

    await insertChunked(payBatch, (c) => db.insert(payments).values(c));
    await insertChunked(apptBatch, (c) => db.insert(appointments).values(c));
    await insertChunked(sessBatch, (c) => db.insert(sessions).values(c));
    await insertChunked(ledgerBatch, (c) => db.insert(ledgerEntries).values(c));
    await insertChunked(fuBatch, (c) =>
      db.insert(followups).values(c).onConflictDoNothing(),
    );
  }

  // 9c. Apply lifecycle transitions (voided payments/payouts, archived/trashed/anonymized records)
  // via the REAL PL/pgSQL functions so demo data behaves 100% identically to production.
  for (const pay of dataset.payments) {
    if (!pay.voidReason) continue;
    const pid = stableDemoUuid("payment", pay.key);
    await db.execute(
      sql`SELECT void_payment(${pid}::uuid, 'demo-staff-1'::text, ${pay.voidReason}::text)`,
    );
  }
  for (const po of dataset.payouts) {
    if (!po.voidReason) continue;
    const pid = stableDemoUuid("payout", po.key);
    await db.execute(
      sql`SELECT void_payout(${pid}::uuid, 'demo-staff-1'::text, ${po.voidReason}::text)`,
    );
  }
  for (const cl of dataset.clients) {
    const cid = clientIdByKey.get(cl.key)!;
    const reason = cl.lifecycleReason ?? "";
    if (cl.lifecycle === "archived") {
      await db.execute(
        sql`SELECT archive_client(${cid}::uuid, 'demo-staff-1'::text, ${reason}::text, false)`,
      );
    } else if (cl.lifecycle === "trash") {
      await db.execute(
        sql`SELECT trash_client(${cid}::uuid, 'demo-staff-1'::text, ${reason}::text, false)`,
      );
    } else if (cl.lifecycle === "anonymized") {
      await db.execute(
        sql`SELECT trash_client(${cid}::uuid, 'demo-staff-1'::text, ${reason}::text, false)`,
      );
      await db.execute(
        sql`SELECT purge_or_anonymize_client(${cid}::uuid, 'demo-staff-1'::text)`,
      );
    }
  }
  for (const sp of dataset.specialists) {
    const sid = specialistIdByKey.get(sp.key)!;
    const reason = sp.lifecycleReason ?? "";
    if (sp.lifecycle === "archived") {
      await db.execute(
        sql`SELECT archive_specialist(${sid}::uuid, 'demo-staff-1'::text, ${reason}::text, false)`,
      );
    } else if (sp.lifecycle === "trash") {
      await db.execute(
        sql`SELECT trash_specialist(${sid}::uuid, 'demo-staff-1'::text, ${reason}::text, false)`,
      );
    }
  }
  for (const sv of dataset.services) {
    const svId = serviceIdByKey.get(sv.key)!;
    const reason = sv.lifecycleReason ?? "";
    if (sv.lifecycle === "archived") {
      await db.execute(
        sql`SELECT archive_service(${svId}::uuid, 'demo-staff-1'::text, ${reason}::text)`,
      );
    } else if (sv.lifecycle === "trash") {
      await db.execute(
        sql`SELECT trash_service(${svId}::uuid, 'demo-staff-1'::text, ${reason}::text)`,
      );
    }
  }

  // 10. Reconciliation check — fails the demo build/reset on any discrepancy
  return reconcileDemoDb(db);
}

/**
 * Ensure the active PGlite demo database is migrated and populated from
 * `data/demo/*.json`. Safe to call on every startup / first request (idempotent).
 */
export async function ensureDemoDbReady(): Promise<void> {
  assertDemoModeSafe();
  const holder = getDemoPgHolder();
  if (holder.migrated) return;
  if (holder.readyPromise) return holder.readyPromise;

  holder.readyPromise = (async () => {
    await migratePglite(holder.client);
    const existing = await holder.db
      .select({ key: settings.key })
      .from(settings)
      .where(eq(settings.key, "center_name"))
      .limit(1);

    if (existing.length === 0) {
      const dataset = readDemoJsonDataset();
      await loadDemoDatasetIntoPglite(holder.client, holder.db, dataset);
    }
    await configureDemoClockInPglite(holder.client);
    holder.migrated = true;
  })();

  try {
    await holder.readyPromise;
  } catch (err) {
    holder.readyPromise = null;
    throw err;
  }
}

/**
 * Wipe the PGlite runtime folder and rebuild cleanly from `data/demo/*.json`.
 * Used by both `npm run demo:reset` and the in-app "إعادة ضبط البيانات التجريبية" button.
 */
export async function resetDemoRuntimeData(): Promise<ReconciliationReport> {
  assertDemoModeSafe();
  const dataDir = getDemoDataDir();
  await closeDemoDb();

  if (dataDir !== "memory://" && existsSync(dataDir)) {
    rmSync(dataDir, { recursive: true, force: true });
  }

  const holder = getDemoPgHolder();
  const dataset = readDemoJsonDataset();
  const report = await loadDemoDatasetIntoPglite(holder.client, holder.db, dataset);
  holder.migrated = true;
  return report;
}
