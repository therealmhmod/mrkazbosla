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
 * Authenticated upload endpoint. The client receives only the generated
 * storage key; the assessment action attaches it to a report row, and files
 * are served exclusively through GET /api/files/<key> after requireStaff().
 */
export async function POST(request: Request) {
  const user = await requireStaff();
  if (!user) return jsonError("UNAUTHENTICATED", 401);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("INVALID_FORM", 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("FILE_REQUIRED", 400);
  if (file.size === 0) return jsonError("FILE_EMPTY", 400);
  if (file.size > MAX_FILE_SIZE_BYTES) return jsonError("FILE_TOO_LARGE", 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detectFileType(bytes);
  if (!detected) return jsonError("UNSUPPORTED_FILE_TYPE", 415);
  if (looksLikeHtmlPolyglot(bytes)) return jsonError("UNSUPPORTED_FILE_TYPE", 415);

  const { key } = await putFile(bytes, detected);
  return Response.json(
    {
      key,
      fileName: sanitizeDisplayFileName(file.name),
      contentType: detected.contentType,
      size: bytes.length,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
