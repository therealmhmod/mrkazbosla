import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Db } from "@/db";
import * as schema from "@/db/schema";
import {
  appointments,
  assessmentFiles,
  assessmentReports,
  auditLog,
  clientRelations,
  clients,
  followups,
  ledgerEntries,
  payments,
  services,
  specialistPayouts,
  specialists,
  specialistServices,
} from "@/db/schema";
import { listServices, listSpecialists } from "@/db/queries/catalog";
import { listClients, searchClientsByNameOrPhone } from "@/db/queries/clients";
import { getDailyCash, getSpecialistStatement } from "@/db/queries/finance";
import { listFollowupsForWeek } from "@/db/queries/followups";
import {
  getClientConsequences,
  getClientLifecycleCounts,
} from "@/db/queries/lifecycle";
import { migratePglite } from "@/demo/db";
import { reconcileDemoDb } from "@/demo/loader";

function pgMsg(err: unknown): string {
  let cur: unknown = err;
  for (let i = 0; i < 6 && cur; i += 1) {
    const m = (cur as { message?: unknown }).message;
    if (typeof m === "string" && !m.startsWith("Failed query:")) return m;
    cur = (cur as { cause?: unknown }).cause;
  }
  return err instanceof Error ? err.message : String(err);
}

describe("Archive / Trash / Purge / Anonymize / Void DB lifecycle (PGlite)", () => {
  let client: PGlite;
  let db: Db;

  let spId: string;
  let svcId: string;

  beforeAll(async () => {
    client = new PGlite({
      dataDir: "memory://",
      extensions: { pg_trgm, btree_gist },
    });
    await migratePglite(client);
    db = drizzle(client, { schema }) as unknown as Db;

    const [sp] = await db
      .insert(specialists)
      .values({ name: "د. سارة اختبار", specialty: "علاج نفسي", active: true })
      .returning({ id: specialists.id });
    spId = sp!.id;

    const [svc] = await db
      .insert(services)
      .values({ name: "جلسة اختبار", category: "فردي", price: "300.00", durationMinutes: 60 })
      .returning({ id: services.id });
    svcId = svc!.id;

    await db.insert(specialistServices).values({
      specialistId: spId,
      serviceId: svcId,
      specialistShare: "180.00",
    });
  }, 30_000);

  afterAll(async () => {
    await client.close();
  });

  it("archives, restores, trashes, and hard-deletes a client without history", async () => {
    const [c] = await db
      .insert(clients)
      .values({ fullName: "عميل بدون سجل", phone: "01009990001", status: "active" })
      .returning({ id: clients.id });
    const cid = c!.id;

    // Must be trashed before purge
    await expect(
      db.execute(sql`SELECT * FROM purge_or_anonymize_client(${cid}::uuid, 'staff-1')`),
    ).rejects.toThrow();

    // Archive -> excluded from default active list & search, included in archived view
    await db.execute(sql`SELECT * FROM archive_client(${cid}::uuid, 'staff-1', 'سفر مؤقت', false)`);
    const activeList = await listClients(db, { view: "active" });
    expect(activeList.rows.some((r) => r.id === cid)).toBe(false);
    const archivedList = await listClients(db, { view: "archived" });
    expect(archivedList.rows.some((r) => r.id === cid)).toBe(true);

    const searchDefault = await searchClientsByNameOrPhone(db, "بدون سجل", 10);
    expect(searchDefault.some((r) => r.id === cid)).toBe(false);
    const searchWithArchived = await searchClientsByNameOrPhone(db, "بدون سجل", 10, {
      includeArchived: true,
    });
    expect(searchWithArchived.some((r) => r.id === cid)).toBe(true);

    // Restore -> back in active
    await db.execute(sql`SELECT restore_client(${cid}::uuid)`);
    const restoredList = await listClients(db, { view: "active" });
    expect(restoredList.rows.some((r) => r.id === cid)).toBe(true);

    // Trash -> hidden from both active and archived, visible in trash
    await db.execute(sql`SELECT * FROM trash_client(${cid}::uuid, 'staff-1', 'حساب مكرر', false)`);
    const counts = await getClientLifecycleCounts(db);
    expect(counts.trash).toBeGreaterThanOrEqual(1);

    // Purge -> hard deleted because no history
    const res = await db.execute(
      sql`SELECT purge_or_anonymize_client(${cid}::uuid, 'staff-1') AS result`,
    );
    const row = (res as unknown as { rows: Array<{ result: { mode: string; filesDeleted: number } }> }).rows[0]?.result;
    expect(row?.mode).toBe("purged");

    const check = await db.select().from(clients).where(eq(clients.id, cid));
    expect(check.length).toBe(0);
  });

  it("anonymizes a client WITH history: wipes all PII/files/notes while keeping finance 100% identical", async () => {
    const [other] = await db
      .insert(clients)
      .values({ fullName: "عميل مرتبط", phone: "01009990002", status: "active" })
      .returning({ id: clients.id });

    const [c] = await db
      .insert(clients)
      .values({
        fullName: "أحمد محمود سري",
        phone: "01009990003",
        secondPhone: "01009990004",
        whatsappPhone: "01009990003",
        dateOfBirth: "1995-05-10",
        guardianName: "محمود سري",
        guardianPhone: "01009990005",
        caseSummary: "ملاحظات حساسة جداً",
        referralSource: "إحالة طبيب",
        discountReason: "خصم عائلي",
        status: "active",
      })
      .returning({ id: clients.id });
    const cid = c!.id;

    await db.insert(clientRelations).values({
      clientId: cid,
      relatedClientId: other!.id,
      relationType: "أخ",
    });

    // Record deposit 500 EGP (payments + ledger_entries)
    const [dep] = await db
      .insert(payments)
      .values({ clientId: cid, amount: "500.00", method: "cash", kind: "deposit", note: "دفعة أولى" })
      .returning({ id: payments.id });
    await db.insert(ledgerEntries).values({
      clientId: cid,
      entryType: "payment",
      amount: "500.00",
      refPaymentId: dep!.id,
    });

    // Create + attend an appointment (300 EGP, 0 discount, specialist share 180, center 120)
    const startsAt = new Date(Date.now() - 48 * 3600 * 1000);
    const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);
    const [appt] = await db
      .insert(appointments)
      .values({
        clientId: cid,
        specialistId: spId,
        serviceId: svcId,
        startsAt,
        endsAt,
        status: "scheduled",
        notes: "ملاحظة موعد سرية",
      })
      .returning({ id: appointments.id });

    const attendRes = await db.execute(
      sql`SELECT mark_attended(${appt!.id}::uuid, 0::numeric, 0::numeric, NULL::text) AS session_id`,
    );
    const sessionId = (attendRes as unknown as { rows: Array<{ session_id: string }> }).rows[0]!.session_id;

    // Attach assessment report + file bytes + audit log + followup note
    const [rep] = await db
      .insert(assessmentReports)
      .values({
        sessionId,
        clientId: cid,
        testName: "اختبار ذكاء سري",
        resultSummary: "نتيجة حساسة",
        reportText: "تقرير طبي حساس",
        fileKey: "assessments/secret-test.pdf",
        fileName: "secret.pdf",
        fileContentType: "application/pdf",
        fileSize: 12,
      })
      .returning({ id: assessmentReports.id });

    await db.insert(assessmentFiles).values({
      fileKey: "assessments/secret-test.pdf",
      reportId: rep!.id,
      originalName: "secret.pdf",
      contentType: "application/pdf",
      sizeBytes: 12,
      sha256: "abc",
      data: Buffer.from("%PDF-1.4\n123"),
    });

    await db.insert(auditLog).values({
      actorId: "staff-1",
      actorLabel: "admin",
      action: "client.update",
      entity: "client",
      entityId: cid,
      summary: { note: "old secret" },
    });

    const from = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const to = new Date(Date.now() + 24 * 3600 * 1000);
    const stmtBefore = await getSpecialistStatement(db, spId, from, to);

    // Trash & anonymize
    await db.execute(sql`SELECT trash_client(${cid}::uuid, 'staff-1', 'طلب مسح', true)`);
    const purgeRes = await db.execute(
      sql`SELECT purge_or_anonymize_client(${cid}::uuid, 'staff-1') AS result`,
    );
    const purgeRow = (purgeRes as unknown as { rows: Array<{ result: { mode: string; filesDeleted: number } }> }).rows[0]?.result;
    expect(purgeRow?.mode).toBe("anonymized");
    expect(Number(purgeRow?.filesDeleted)).toBe(1);

    // Verify all PII wiped
    const [afterClient] = await db.select().from(clients).where(eq(clients.id, cid));
    expect(afterClient!.fullName).toMatch(/^عميل محذوف #/);
    expect(afterClient!.phone).toBe("00000000000");
    expect(afterClient!.secondPhone).toBeNull();
    expect(afterClient!.whatsappPhone).toBeNull();
    expect(afterClient!.dateOfBirth).toBeNull();
    expect(afterClient!.guardianName).toBeNull();
    expect(afterClient!.guardianPhone).toBeNull();
    expect(afterClient!.caseSummary).toBe("");
    expect(afterClient!.referralSource).toBeNull();
    expect(afterClient!.discountReason).toBeNull();
    expect(afterClient!.anonymizedAt).not.toBeNull();

    const filesAfter = await db
      .select()
      .from(assessmentFiles)
      .where(eq(assessmentFiles.fileKey, "assessments/secret-test.pdf"));
    expect(filesAfter.length).toBe(0);

    const relsAfter = await db.select().from(clientRelations).where(eq(clientRelations.clientId, cid));
    expect(relsAfter.length).toBe(0);

    const [apptAfter] = await db.select().from(appointments).where(eq(appointments.id, appt!.id));
    expect(apptAfter!.notes).toBe("");

    // Search no longer finds by old name or phone
    expect((await searchClientsByNameOrPhone(db, "أحمد محمود سري", 10, { includeArchived: true })).length).toBe(0);
    expect((await searchClientsByNameOrPhone(db, "01009990003", 10, { includeArchived: true })).length).toBe(0);

    // Follow-up hidden from weekly list
    const [fu] = await db.select().from(followups).where(eq(followups.clientId, cid));
    if (fu) {
      expect(fu.note).toBe("");
      const weekFu = await listFollowupsForWeek(db, fu.weekStart);
      expect(weekFu.some((f) => f.followup.clientId === cid)).toBe(false);
    }

    // Finance & statements 100% identical!
    const stmtAfter = await getSpecialistStatement(db, spId, from, to);
    expect(stmtAfter.earned).toBe(stmtBefore.earned);
    expect(stmtAfter.remainingAllTime).toBe(stmtBefore.remainingAllTime);

    const balRes = await db.execute(sql`SELECT balance::text FROM client_balances WHERE client_id = ${cid}::uuid`);
    expect((balRes as unknown as { rows: Array<{ balance: string }> }).rows[0]?.balance).toBe("200.00");
  });

  it("blocks hard-deleting specialist or service with history, allows purging without history", async () => {
    // spId & svcId have history -> trash then purge must fail
    await db.execute(sql`SELECT trash_specialist(${spId}::uuid, 'staff-1', '', false)`);
    try {
      await db.execute(sql`SELECT purge_specialist(${spId}::uuid)`);
      expect.unreachable("Should reject purging specialist with history");
    } catch (e) {
      expect(pgMsg(e)).toContain("cannot be permanently deleted");
    }
    await db.execute(sql`SELECT restore_specialist(${spId}::uuid)`);

    await db.execute(sql`SELECT trash_service(${svcId}::uuid, 'staff-1', '')`);
    try {
      await db.execute(sql`SELECT purge_service(${svcId}::uuid)`);
      expect.unreachable("Should reject purging service with history");
    } catch (e) {
      expect(pgMsg(e)).toContain("cannot be permanently deleted");
    }
    await db.execute(sql`SELECT restore_service(${svcId}::uuid)`);

    // Fresh specialist & service without history -> trash & purge succeed
    const [freshSp] = await db
      .insert(specialists)
      .values({ name: "أخصائي مؤقت", specialty: "تجربة" })
      .returning({ id: specialists.id });
    await db.execute(sql`SELECT trash_specialist(${freshSp!.id}::uuid, 'staff-1', '', false)`);
    expect((await listSpecialists(db, "active")).some((s) => s.id === freshSp!.id)).toBe(false);
    await db.execute(sql`SELECT purge_specialist(${freshSp!.id}::uuid)`);
    expect((await listSpecialists(db, "all")).some((s) => s.id === freshSp!.id)).toBe(false);

    const [freshSvc] = await db
      .insert(services)
      .values({ name: "خدمة مؤقتة", category: "تجربة", price: "100.00", durationMinutes: 30 })
      .returning({ id: services.id });
    await db.execute(sql`SELECT trash_service(${freshSvc!.id}::uuid, 'staff-1', '')`);
    expect((await listServices(db, "active")).some((s) => s.id === freshSvc!.id)).toBe(false);
    await db.execute(sql`SELECT purge_service(${freshSvc!.id}::uuid)`);
    expect((await listServices(db, "all")).some((s) => s.id === freshSvc!.id)).toBe(false);
  });

  it("voids payment & payout via append-only reversals and prevents double-void", async () => {
    const [c] = await db
      .insert(clients)
      .values({ fullName: "عميل إلغاء دفعة", phone: "01009990010", status: "active" })
      .returning({ id: clients.id });
    const cid = c!.id;

    const [payRow] = await db
      .insert(payments)
      .values({ clientId: cid, amount: "400.00", method: "instapay", kind: "deposit", note: "دفعة بالخطأ" })
      .returning({ id: payments.id });
    const paymentId = payRow!.id;
    await db.insert(ledgerEntries).values({
      clientId: cid,
      entryType: "payment",
      amount: "400.00",
      refPaymentId: paymentId,
    });

    const dayFrom = new Date(Date.now() - 24 * 3600 * 1000);
    const dayTo = new Date(Date.now() + 24 * 3600 * 1000);
    const cashBefore = await getDailyCash(db, dayFrom, dayTo);

    // Concurrent double-void: exactly 1 succeeds, 1 fails with already voided
    const results = await Promise.allSettled([
      db.execute(sql`SELECT void_payment(${paymentId}::uuid, 'staff-1', 'إدخال مكرر')`),
      db.execute(sql`SELECT void_payment(${paymentId}::uuid, 'staff-1', 'إدخال مكرر')`),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
    expect(pgMsg((rejected[0] as PromiseRejectedResult).reason)).toContain("already voided");

    // Balance is back to 0, daily cash dropped by 400 EGP, ledger append-only intact
    const balRes = await db.execute(sql`SELECT balance::text FROM client_balances WHERE client_id = ${cid}::uuid`);
    expect((balRes as unknown as { rows: Array<{ balance: string }> }).rows[0]?.balance).toBe("0.00");

    const cashAfter = await getDailyCash(db, dayFrom, dayTo);
    expect(cashBefore.total - cashAfter.total).toBe(40000);

    // Ledger append-only trigger still blocks DELETE
    await expect(db.delete(ledgerEntries).where(eq(ledgerEntries.clientId, cid))).rejects.toThrow();

    // Payout void
    const [po] = await db
      .insert(specialistPayouts)
      .values({ specialistId: spId, amount: "100.00", method: "cash", note: "دفعة أخصائي" })
      .returning({ id: specialistPayouts.id });

    const stmtBefore = await getSpecialistStatement(db, spId, dayFrom, dayTo);
    await db.execute(sql`SELECT * FROM void_payout(${po!.id}::uuid, 'staff-1', 'خطأ في المبلغ')`);
    const stmtAfter = await getSpecialistStatement(db, spId, dayFrom, dayTo);
    expect(stmtAfter.remainingAllTime - stmtBefore.remainingAllTime).toBe(10000);

    // Double-void payout rejected
    try {
      await db.execute(sql`SELECT void_payout(${po!.id}::uuid, 'staff-1', 'مرة أخرى')`);
      expect.unreachable("Should reject double-void payout");
    } catch (e) {
      expect(pgMsg(e)).toContain("already voided");
    }
  });

  it("enforces appointment delete rules and recurring series scopes", async () => {
    const [c] = await db
      .insert(clients)
      .values({ fullName: "عميل مواعيد متكررة", phone: "01009990020", status: "active" })
      .returning({ id: clients.id });
    const cid = c!.id;
    const groupId = crypto.randomUUID();
    const base = Date.now() + 72 * 3600 * 1000;

    const insertedIds: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const startsAt = new Date(base + i * 7 * 24 * 3600 * 1000);
      const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);
      const [row] = await db
        .insert(appointments)
        .values({
          clientId: cid,
          specialistId: spId,
          serviceId: svcId,
          startsAt,
          endsAt,
          status: "scheduled",
          recurrenceGroupId: groupId,
        })
        .returning({ id: appointments.id });
      insertedIds.push(row!.id);
    }

    // Mark first attended -> cannot delete it directly
    await db.execute(sql`SELECT mark_attended(${insertedIds[0]!}::uuid, 0::numeric, 0::numeric, NULL::text)`);
    try {
      await db.execute(sql`SELECT delete_appointment(${insertedIds[0]!}::uuid, 'single')`);
      expect.unreachable("Attended appointment must not be deletable");
    } catch (e) {
      expect(pgMsg(e)).toContain("cannot delete attended appointment");
    }

    // Scope 'following' from index 1 deletes index 1 & 2 (leaves index 0 attended)
    const delRes = await db.execute(
      sql`SELECT delete_appointment(${insertedIds[1]!}::uuid, 'following') AS cnt`,
    );
    expect(Number((delRes as unknown as { rows: Array<{ cnt: number }> }).rows[0]?.cnt)).toBe(2);

    const remaining = await db
      .select()
      .from(appointments)
      .where(eq(appointments.recurrenceGroupId, groupId));
    expect(remaining.length).toBe(1);
    expect(remaining[0]!.id).toBe(insertedIds[0]);

    // Detect restore phone conflict
    const [dup1] = await db
      .insert(clients)
      .values({ fullName: "صاحب الرقم الأول", phone: "01009990099", status: "active" })
      .returning({ id: clients.id });
    await db.execute(sql`SELECT * FROM archive_client(${dup1!.id}::uuid, 'staff-1', '', false)`);
    await db
      .insert(clients)
      .values({ fullName: "صاحب الرقم الجديد", phone: "01009990099", status: "active" });

    const conseq = await getClientConsequences(db, dup1!.id);
    expect(conseq?.restorePhoneConflict?.fullName).toBe("صاحب الرقم الجديد");
  });

  it("reconciles 100% of ledger balances, session splits, and specialist statements after all operations", async () => {
    const report = await reconcileDemoDb(db);
    expect(report.ok).toBe(true);
    expect(report.sessionsChecked).toBeGreaterThanOrEqual(2);
  });
});
