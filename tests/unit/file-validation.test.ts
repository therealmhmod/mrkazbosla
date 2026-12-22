import { describe, expect, it } from "vitest";

import {
  detectFileType,
  looksLikeHtmlPolyglot,
  sanitizeDisplayFileName,
} from "@/lib/file-validation";

describe("detectFileType (magic bytes)", () => {
  it("detects PDF", () => {
    expect(detectFileType(new TextEncoder().encode("%PDF-1.7 body"))).toEqual({
      ext: "pdf",
      contentType: "application/pdf",
    });
  });
  it("detects JPEG and PNG by signature", () => {
    expect(detectFileType(new Uint8Array([0xff, 0xd8, 0xff, 0x00]))?.ext).toBe("jpg");
    expect(
      detectFileType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]))?.ext,
    ).toBe("png");
  });
  it("rejects executables and empty input regardless of name", () => {
    expect(detectFileType(new TextEncoder().encode("MZ\x90\x00 binary"))).toBeNull();
    expect(detectFileType(new Uint8Array([]))).toBeNull();
  });
});

describe("polyglot guard", () => {
  it("flags HTML/script payloads", () => {
    expect(looksLikeHtmlPolyglot(new TextEncoder().encode("<html><script>x</script>"))).toBe(true);
    expect(looksLikeHtmlPolyglot(new TextEncoder().encode("%PDF-1.4 normal content"))).toBe(false);
  });
});

describe("sanitizeDisplayFileName", () => {
  it("strips directories and traversal", () => {
    expect(sanitizeDisplayFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeDisplayFileName("C:\\fake\\report.pdf")).toBe("report.pdf");
    expect(sanitizeDisplayFileName("")).toBe("report");
  });
});
