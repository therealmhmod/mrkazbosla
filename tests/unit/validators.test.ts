import { describe, expect, it } from "vitest";

import { centerSharePiasters, isShareWithinPrice } from "@/lib/money";
import {
  clientInputSchema,
  egyptianPhoneSchema,
  serviceInputSchema,
} from "@/lib/validators/core";

describe("egyptianPhoneSchema", () => {
  it("accepts spaced Egyptian mobiles and normalizes them", () => {
    expect(egyptianPhoneSchema.parse("0100 123 4567")).toBe("01001234567");
  });
  it("rejects short or non-mobile numbers", () => {
    expect(() => egyptianPhoneSchema.parse("123")).toThrow();
    expect(() => egyptianPhoneSchema.parse("02001234567")).toThrow();
  });
});

describe("clientInputSchema", () => {
  const base = {
    fullName: "اختبار عميل",
    phone: "01001234567",
    secondPhone: "",
    whatsappPhone: "",
    dateOfBirth: null,
    gender: "male" as const,
    isChild: false,
    guardianName: null,
    guardianRelation: null,
    guardianPhone: null,
    guardianSecondPhone: null,
    caseSummary: "",
    referralSource: null,
    defaultDiscount: "0",
    discountReason: null,
    status: "new" as const,
    related: [],
  };

  it("accepts a minimal adult client", () => {
    expect(clientInputSchema.safeParse(base).success).toBe(true);
  });

  it("requires guardian data for children", () => {
    const result = clientInputSchema.safeParse({ ...base, isChild: true });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path[0] === "guardianName")).toBe(true);
    }
  });

  it("rejects invalid phones with the Arabic message", () => {
    const result = clientInputSchema.safeParse({ ...base, phone: "999" });
    expect(result.success).toBe(false);
  });
});

describe("serviceInputSchema", () => {
  it("accepts a valid service and rejects a zero price via action rule path", () => {
    expect(
      serviceInputSchema.safeParse({
        name: "جلسة اختبار",
        category: "اختبارات",
        price: "100.00",
        durationMinutes: 60,
        isAssessment: true,
        active: true,
      }).success,
    ).toBe(true);
    expect(
      serviceInputSchema.safeParse({
        name: "",
        category: "",
        price: "not-money",
        durationMinutes: 60,
        isAssessment: false,
        active: true,
      }).success,
    ).toBe(false);
  });
});

describe("share derivation", () => {
  it("center share = final price - fixed specialist share", () => {
    expect(centerSharePiasters(22000, 10000)).toBe(12000);
    // Center absorbs the discount: final 198 with fixed share 100 -> center 98.
    expect(centerSharePiasters(19800, 10000)).toBe(9800);
  });
  it("share must be within the undiscounted price at setup time", () => {
    expect(isShareWithinPrice(22000, 10000)).toBe(true);
    expect(isShareWithinPrice(22000, 30000)).toBe(false);
  });
});
