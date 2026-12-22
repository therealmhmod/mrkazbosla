import { eq } from "drizzle-orm";

import { assessmentReports, createRequestDb } from "@/db";
import { getFileBytes } from "@/lib/files";
import { requireStaff } from "@/lib/require-staff";

export const dynamic = "force-dynamic";

function jsonError(error: string, status: number): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

/**
 * Serve a private assessment file from Neon `assessment_files`. Authenticated
 * staff only; the key must belong to an assessment report row. Path traversal,
 * encoded traversal, and null bytes are rejected before any database access.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const user = await requireStaff();
  if (!user) return jsonError("UNAUTHENTICATED", 401);

  const segments = await params.then((p) => p.key);
  const key = segments.map((s) => decodeURIComponent(s)).join("/");
  if (
    key.includes("\0") ||
    key.includes("\\") ||
    key.split("/").some((part) => part === ".." || part === "") ||
    !key.startsWith("assessments/")
  ) {
    return jsonError("INVALID_KEY", 400);
  }

  const { db, close } = createRequestDb();
  try {
    const [report] = await db
      .select({
        fileName: assessmentReports.fileName,
        fileContentType: assessmentReports.fileContentType,
      })
      .from(assessmentReports)
      .where(eq(assessmentReports.fileKey, key))
      .limit(1);
    if (!report) return jsonError("NOT_FOUND", 404);

    const bytes = await getFileBytes(db, key);
    if (!bytes) return jsonError("NOT_FOUND", 404);

    const safeName = (report.fileName ?? "report").replace(/[\r\n"]/g, "");
    const contentType = report.fileContentType ?? "application/octet-stream";
    return new Response(bytes as BodyInit, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition":
          `inline; filename="${safeName.replace(/[^\x20-\x7e]/g, "_")}"` +
          `; filename*=UTF-8''${encodeURIComponent(safeName)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } finally {
    await close();
  }
}
