import { describe, expect, it } from "vitest";

import {
  buildWhatsAppLink,
  normalizeEgyptianWhatsApp,
  renderWhatsAppTemplate,
} from "@/lib/whatsapp";

describe("normalizeEgyptianWhatsApp", () => {
  it("normalizes local 01 numbers", () => {
    expect(normalizeEgyptianWhatsApp("0100 123 4567")).toBe("201001234567");
    expect(normalizeEgyptianWhatsApp("0111-320-4488")).toBe("201113204488");
  });
  it("normalizes +20 and 0020 international forms", () => {
    expect(normalizeEgyptianWhatsApp("+20 100 123 4567")).toBe("201001234567");
    expect(normalizeEgyptianWhatsApp("00201001234567")).toBe("201001234567");
    expect(normalizeEgyptianWhatsApp("201001234567")).toBe("201001234567");
  });
  it("rejects invalid numbers", () => {
    expect(normalizeEgyptianWhatsApp("12345")).toBeNull();
    expect(normalizeEgyptianWhatsApp("01301234567")).toBeNull();
    expect(normalizeEgyptianWhatsApp("+44 20 7946 0958")).toBeNull();
  });
});

describe("template rendering and links", () => {
  const vars = {
    client_name: "عمر",
    specialist_name: "أ. منى عادل",
    last_session_date: "16/12/2026",
    center_phone: "01000001122",
  };

  it("fills all placeholders", () => {
    expect(
      renderWhatsAppTemplate("مرحباً {client_name} مع {specialist_name} بتاريخ {last_session_date} {center_phone}", vars),
    ).toBe("مرحباً عمر مع أ. منى عادل بتاريخ 16/12/2026 01000001122");
  });

  it("builds an encoded wa.me link", () => {
    const link = buildWhatsAppLink("0100 123 4567", "مرحباً {client_name}", vars);
    expect(link).toContain("https://wa.me/201001234567?text=");
    expect(link).toContain(encodeURIComponent("مرحباً عمر"));
  });

  it("returns null for invalid numbers", () => {
    expect(buildWhatsAppLink("123", "مرحباً {client_name}", vars)).toBeNull();
  });
});
