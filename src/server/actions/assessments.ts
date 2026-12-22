"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { assessmentFiles, assessmentReports, clientSpecialistLinks, sessions, type Db } from "@/db";
import { writeAudit } from "@/lib/audit";
import { ar } from "@/lib/i18n/ar";
import { ActionError, withStaffAction, type ActionResult } from "@/lib/server-action";
import {
  endCareSchema,
  saveAssessmentReportSchema,
  type saveAssessmentReportSchema as SaveSchema,
} from "@/lib/validators/assessments";
import type { z } from "zod";

type SaveInput = z.infer<typeof SaveSchema>;

/** Insert (or replace) the assessment report attached to an attended session. */
export async function insertAssessmentReport(
  db: Db,
  sessionId: string,
  input: Omit<SaveInput, "sessionId">,
) {
  const [session] = await db
    .select({ clientId: sessions.clientId, undoneAt: sessions.undoneAt })
    .from(sessions)
    .where(eq(sessions.id, sessionId))
    .limit(1);
  if (!session || session.undoneAt) throw new ActionError(ar.actionErrors.notFound);

  const [row] = await db
    .insert(assessmentReports)
    .values({
      sessionId,
      clientId: session.clientId,
      testName: input.testName,
      resultSummary: input.resultSummary,
      reportText: input.reportText,
      fileKey: input.file?.key ?? null,
      fileName: input.file?.fileName ?? null,
      fileContentType: input.file?.contentType ?? null,
      fileSize: input.file?.size ?? null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: assessmentReports.sessionId,
      set: {
        testName: input.testName,
        resultSummary: input.resultSummary,
        reportText: input.reportText,
        fileKey: input.file?.key ?? null,
        fileName: input.file?.fileName ?? null,
        fileContentType: input.file?.contentType ?? null,
        fileSize: input.file?.size ?? null,
        updatedAt: new Date(),
      },
    })
    .returning({ id: assessmentReports.id });

  if (input.file?.key && row?.id) {
    await db
      .update(assessmentFiles)
      .set({ reportId: row.id })
      .where(eq(assessmentFiles.fileKey, input.file.key));
  }
  return row;
}

export async function saveAssessmentReport(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return withStaffAction(saveAssessmentReportSchema, raw, async (input, { user, db }) => {
    const row = await insertAssessmentReport(db, input.sessionId, input);
    await writeAudit(db, user, {
      action: "assessment.save",
      entity: "assessment_report",
      entityId: row.id,
      summary: { hasFile: Boolean(input.file) },
    });
    revalidatePath("/clients");
    return { id: row.id };
  });
}

export async function endCareWithSpecialist(
  raw: unknown,
): Promise<ActionResult<{ clientId: string; specialistId: string }>> {
  return withStaffAction(endCareSchema, raw, async (input, { user, db }) => {
    const [link] = await db
      .select({ id: clientSpecialistLinks.id })
      .from(clientSpecialistLinks)
      .where(
        and(
          eq(clientSpecialistLinks.clientId, input.clientId),
          eq(clientSpecialistLinks.specialistId, input.specialistId),
          isNull(clientSpecialistLinks.endedAt),
        ),
      )
      .orderBy(desc(clientSpecialistLinks.startedAt))
      .limit(1);
    if (!link) throw new ActionError(ar.actionErrors.notFound);

    await db
      .update(clientSpecialistLinks)
      .set({ endedAt: new Date() })
      .where(eq(clientSpecialistLinks.id, link.id));

    await writeAudit(db, user, {
      action: "client.care_end",
      entity: "client_specialist_link",
      entityId: link.id,
      summary: { clientId: input.clientId, specialistId: input.specialistId },
    });
    revalidatePath(`/clients/${input.clientId}`);
    return { clientId: input.clientId, specialistId: input.specialistId };
  });
}
