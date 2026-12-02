import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/csv";

describe("csv", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('Ada, "Mama" & co')).toBe('"Ada, ""Mama"" & co"');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
  });
  it("neutralises spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+2348031234567")).toBe("'+2348031234567");
  });
  it("formats dates and empties", () => {
    expect(csvCell(new Date("2026-12-02T00:00:00Z"))).toBe("2026-12-02T00:00:00.000Z");
    expect(csvCell(null)).toBe("");
  });
  it("builds rows with CRLF", () => {
    expect(toCsv(["a", "b"], [[1, 2]])).toBe("a,b\r\n1,2\r\n");
  });
});
