export type DetectedFile = { ext: string; contentType: string };

/** Identify PDF/JPG/PNG by magic bytes — never trust the declared type or extension. */
export function detectFileType(bytes: Uint8Array): DetectedFile | null {
  if (bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return { ext: "pdf", contentType: "application/pdf" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: "jpg", contentType: "image/jpeg" };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return { ext: "png", contentType: "image/png" };
  }
  return null;
}

/** Cheap polyglot guard: HTML/script payloads hiding in the first kilobyte. */
export function looksLikeHtmlPolyglot(bytes: Uint8Array): boolean {
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 1024)).toLowerCase();
  return head.includes("<script") || head.includes("<html") || head.includes("<!doctype");
}

/** Display filename only — strip any path, control chars and null bytes. */
export function sanitizeDisplayFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  const fallback = "report";
  const truncated = cleaned.slice(0, 120);
  return truncated || fallback;
}

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
