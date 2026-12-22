import { describe, expect, it } from "vitest";

import { normalizeArabic } from "@/lib/arabic";

describe("normalizeArabic", () => {
  it("normalizes alef variants, yaa, taa marbuta, tashkeel, tatweel, and digits", () => {
    expect(normalizeArabic("أَحْمَد إِبْرَاهِيم")).toBe("احمد ابراهيم");
    expect(normalizeArabic("آمال مصطفيّ")).toBe("امال مصطفي");
    expect(normalizeArabic("سارة — سارـــة")).toBe("ساره — ساره");
    expect(normalizeArabic("منى هدى")).toBe("مني هدي");
    expect(normalizeArabic("٠١٠١٢٣٤٥٦٧٨")).toBe("01012345678");
    expect(normalizeArabic("  أحمد   علي  ")).toBe("احمد علي");
  });
});
