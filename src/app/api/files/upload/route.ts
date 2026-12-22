import { createRequestDb } from "@/db";
import { putFile } from "@/lib/files";
import {
  detectFileType,
  looksLikeHtmlPolyglot,
  MAX_FILE_SIZE_BYTES,
  sanitizeDisplayFileName,
} from "@/lib/file-validation";
import { requireStaff } from "@/lib/require-staff";

export const dynamic = "force-dynamic";

function jsonError(error: string, status: number): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

/**
 * Authenticated upload endpoint. Stores bytes in Neon (`assessment_files`),
 * returning only the server-generated storage key. Files are served exclusively
 * through GET /api/files/<key> after requireStaff().
 */
export async function POST(request: Request) {
  const user = await requireStaff();
  if (!user) return jsonError("UNAUTHENTICATED", 401);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("INVALID_BODY", 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("MISSING_FILE", 400);
  if (file.size === 0) return jsonError("EMPTY_FILE", 400);
  if (file.size > MAX_FILE_SIZE_BYTES) return jsonError("FILE_TOO_LARGE", 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detectFileType(bytes);
  if (!detected || looksLikeHtmlPolyglot(bytes)) {
    return jsonError("UNSUPPORTED_FILE_TYPE", 415);
  }

  const fileName = sanitizeDisplayFileName(file.name);
  const { db, close } = createRequestDb();
  try {
    const { key } = await putFile(db, bytes, detected, fileName);
    return Response.json(
      { key, fileName, contentType: detected.contentType, size: bytes.length },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } finally {
    await close();
  }
}
