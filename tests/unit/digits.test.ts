import { describe, expect, it } from "vitest";

import { normalizeDigits } from "@/lib/digits";

describe("normalizeDigits", () => {
  it("converts Arabic-Indic and Persian digits and decimal separator to Western digits", () => {
    expect(normalizeDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(normalizeDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(normalizeDigits("٢٢٠٫٥٠")).toBe("220.50");
    expect(normalizeDigits("١٤")).toBe("14");
    expect(normalizeDigits("٠١٠٠٠٠٠٠٠٠١")).toBe("01000000001");
  });

  it("leaves Western digits and Arabic/Latin text untouched", () => {
    expect(normalizeDigits("125.50")).toBe("125.50");
    expect(normalizeDigits("كريم Karim 123")).toBe("كريم Karim 123");
  });
});
