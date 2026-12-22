import { describe, expect, it } from "vitest";

import { escapeCsvCell, toCsv } from "@/lib/csv";

describe("escapeCsvCell", () => {
  it("neutralizes spreadsheet formula injection", () => {
    expect(escapeCsvCell("=2+2")).toBe("'=2+2");
    expect(escapeCsvCell("+cmd")).toBe("'+cmd");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
  });
  it("quotes cells containing commas, quotes or newlines", () => {
    expect(escapeCsvCell('a,"b"')).toBe('"a,""b"""');
    expect(escapeCsvCell("line\nbreak")).toBe('"line\nbreak"');
  });
  it("leaves plain text untouched", () => {
    expect(escapeCsvCell("عميل عادي")).toBe("عميل عادي");
    expect(escapeCsvCell(220)).toBe("220");
  });
});

describe("toCsv", () => {
  it("joins rows with CRLF and escapes each cell", () => {
    expect(toCsv([["a", "=x"], ["b", "c"]])).toBe("a,'=x\r\nb,c");
  });
});
