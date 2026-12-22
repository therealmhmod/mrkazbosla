import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";

import { assessmentFiles, type Db } from "@/db";
import type { DetectedFile } from "@/lib/file-validation";

/**
 * Private file storage for assessment reports backed by Neon Postgres
 * (`assessment_files` table, bytea column isolated from report list queries).
 * Keys are always server-generated (`assessments/<uuid>.<ext>`).
 */
export async function putFile(
  db: Db,
  bytes: Uint8Array,
  detected: DetectedFile,
  originalName: string,
): Promise<{ key: string; sha256: string }> {
  const key = `assessments/${randomUUID()}.${detected.ext}`;
  const buffer = Buffer.from(bytes);
  const sha256 = createHash("sha256").update(buffer).digest("hex");

  await db.insert(assessmentFiles).values({
    fileKey: key,
    originalName,
    contentType: detected.contentType,
    sizeBytes: buffer.length,
    sha256,
    data: buffer,
  });

  return { key, sha256 };
}

export async function getFileBytes(db: Db, key: string): Promise<Uint8Array | null> {
  const [row] = await db
    .select({ data: assessmentFiles.data })
    .from(assessmentFiles)
    .where(eq(assessmentFiles.fileKey, key))
    .limit(1);
  if (!row) return null;
  return new Uint8Array(row.data);
}
