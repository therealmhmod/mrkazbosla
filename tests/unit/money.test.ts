import { describe, expect, it } from "vitest";

import {
  addPiasters,
  formatMoney,
  parseToPiasters,
  piastersToDecimalString,
  subtractPiasters,
} from "@/lib/money";

describe("parseToPiasters", () => {
  it("parses whole pounds", () => {
    expect(parseToPiasters("220")).toBe(22000);
  });
  it("parses decimal pounds without floating point", () => {
    expect(parseToPiasters("220.5")).toBe(22050);
    expect(parseToPiasters("220.05")).toBe(22005);
    expect(parseToPiasters("0.10")).toBe(10);
  });
  it("parses negatives, commas and whitespace", () => {
    expect(parseToPiasters(" -1,234.50 ")).toBe(-123450);
  });
  it("rejects invalid input", () => {
    expect(() => parseToPiasters("12.345")).toThrow();
    expect(() => parseToPiasters("abc")).toThrow();
    expect(() => parseToPiasters("1e3")).toThrow();
  });
});

describe("formatMoney", () => {
  it("formats whole EGP amounts like the design", () => {
    expect(formatMoney(22000)).toBe("220 ج.م");
    expect(formatMoney(220000)).toBe("2,200 ج.م");
  });
  it("formats fractional and negative amounts", () => {
    expect(formatMoney(22050)).toBe("220.50 ج.م");
    expect(formatMoney(-45000)).toBe("-450 ج.م");
  });
  it("round-trips through piastersToDecimalString", () => {
    expect(piastersToDecimalString(22050)).toBe("220.50");
    expect(parseToPiasters(piastersToDecimalString(-123450))).toBe(-123450);
  });
});

describe("piasters arithmetic stays integral", () => {
  it("adds and subtracts exactly", () => {
    expect(addPiasters(10, 20)).toBe(30);
    expect(subtractPiasters(100, 250)).toBe(-150);
  });
});
