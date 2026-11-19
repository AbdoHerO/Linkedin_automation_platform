import { describe, expect, it } from "vitest";

import { buildLeadWhere, leadsToCsv, parseLeadsCsv, parseLeadStatus, parseTagList } from "@/services/leads";
import { csvCell, detectDelimiter, parseCsv, toCsv } from "@/services/metrics-import";

describe("CSV escaping and formula-injection protection", () => {
  it("quotes cells with delimiters, quotes and line breaks", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("Acme, Inc.")).toBe('"Acme, Inc."');
    expect(csvCell('She said "hi"')).toBe('"She said ""hi"""');
    expect(csvCell("line 1\nline 2")).toBe('"line 1\nline 2"');
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell(" padded ")).toBe('" padded "');
  });

  it("prefixes cells starting with = + - @ (and tab / CR) with a quote", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("+33 6 12 34 56 78")).toBe("'+33 6 12 34 56 78");
    expect(csvCell("-2+3+cmd|' /C calc'!A0")).toBe("'-2+3+cmd|' /C calc'!A0");
    expect(csvCell("@SUM(A1:A9)")).toBe("'@SUM(A1:A9)");
    expect(csvCell("\t=1")).toBe("'\t=1");
    expect(csvCell('=HYPERLINK("http://evil","x")')).toBe(`"'=HYPERLINK(""http://evil"",""x"")"`);
  });

  it("writes numbers as numbers, null as an empty cell (not available) and dates as ISO", () => {
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(0)).toBe("0");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(new Date("2026-11-19T10:00:00Z"))).toBe("2026-11-19T10:00:00.000Z");
  });

  it("serializes with a UTF-8 BOM and CRLF line endings", () => {
    const out = toCsv([["Name", "Note"], ["Yasmine", "=cmd"]]);
    expect(out.charCodeAt(0)).toBe(0xfeff);
    expect(out.slice(1)).toBe("Name,Note\r\nYasmine,'=cmd\r\n");
  });
});

describe("CSV parsing", () => {
  it("handles quoted fields with delimiters, escaped quotes and embedded newlines", () => {
    const rows = parseCsv('a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\nlast,,\n');
    expect(rows).toEqual([
      ["a", "b", "c"],
      ["x, y", 'say "hi"', "line1\nline2"],
      ["last", "", ""],
    ]);
  });

  it("strips a BOM, detects ; and tab delimiters and keeps empty records for row numbering", () => {
    expect(parseCsv(String.fromCharCode(0xfeff) + "Name;Company\nA;B")).toEqual([
      ["Name", "Company"],
      ["A", "B"],
    ]);
    expect(detectDelimiter("Name\tCompany\tTitle")).toBe("\t");
    expect(detectDelimiter('"a,b";c;d')).toBe(";");
    expect(parseCsv("h1,h2\n\nv1,v2")).toEqual([["h1", "h2"], [""], ["v1", "v2"]]);
  });
});

describe("leads CSV import (pure parsing step)", () => {
  it("reads LinkedIn's connections export (preamble, first/last name) and reports unmapped columns", () => {
    const csv = [
      "Notes:",
      '"When exporting your connection data, you may notice that some of the email addresses are missing."',
      "",
      "First Name,Last Name,URL,Email Address,Company,Position,Connected On",
      "Yasmine,Alaoui,https://www.linkedin.com/in/yasmine-alaoui/,y@example.com,Atlas Labs,Head of Growth,03 Nov 2026",
      "Omar,Benali,linkedin.com/in/omar-b,,Souk Tech,CTO,01 Nov 2026",
    ].join("\n");
    const parsed = parseLeadsCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.candidates).toHaveLength(2);
    expect(parsed.candidates[0]).toMatchObject({
      row: 5,
      fullName: "Yasmine Alaoui",
      linkedinUrl: "https://www.linkedin.com/in/yasmine-alaoui",
      company: "Atlas Labs",
      jobTitle: "Head of Growth",
      source: "CSV_IMPORT",
      status: "NEW",
    });
    expect(parsed.candidates[1].linkedinUrl).toBe("https://www.linkedin.com/in/omar-b");
    expect(parsed.unmappedColumns).toEqual(["Email Address", "Connected On"]);
  });

  it("validates rows, reports errors per row and de-duplicates by LinkedIn URL inside the file", () => {
    const csv = [
      "Name,LinkedIn URL,Status,Tags,Follow-up date,Source",
      "Ana Lima,https://www.linkedin.com/in/ana,Qualified,vip; Prospect ,2026-12-01,Conference 2026",
      ",https://www.linkedin.com/in/nobody,,,,",
      "Bad Url,https://example.com/in/x,,,,",
      "Ana Again,https://linkedin.com/in/ana/,,,,",
      "Weird Status,,Maybe later,,,",
      "No Url Person,,not interested,,31/02/2026,",
    ].join("\n");
    const parsed = parseLeadsCsv(csv);
    expect(parsed.candidates.map((c) => c.fullName)).toEqual(["Ana Lima"]);
    expect(parsed.candidates[0]).toMatchObject({ status: "QUALIFIED", tags: ["vip", "Prospect"], source: "CSV_IMPORT" });
    expect(parsed.candidates[0].notes).toBe("Source: Conference 2026");
    expect(parsed.candidates[0].followUpAt?.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(parsed.skipped).toEqual([{ row: 5, reason: "Duplicate of row 2 (same LinkedIn URL)" }]);
    expect(parsed.errors.map((e) => e.row)).toEqual([3, 4, 6, 7]);
    expect(parsed.errors.find((e) => e.row === 3)!.message).toMatch(/Name is missing/);
    expect(parsed.errors.find((e) => e.row === 4)!.message).toMatch(/linkedin\.com/);
    expect(parsed.errors.find((e) => e.row === 6)!.message).toMatch(/Unknown status/);
    expect(parsed.errors.find((e) => e.row === 7)!.message).toMatch(/Follow-up date/);
  });

  it("requires a name column", () => {
    expect(() => parseLeadsCsv("Company,Title\nAcme,CEO")).toThrow();
  });

  it("round-trips this app's own export, with formula protection on hostile names", () => {
    const csv = leadsToCsv([
      {
        fullName: "=HYPERLINK(\"http://evil\")",
        linkedinUrl: "https://www.linkedin.com/in/evil",
        company: "Acme, Inc.",
        jobTitle: "CEO",
        industry: null,
        location: "Casablanca",
        source: "MANUAL",
        status: "INTERESTED",
        tags: [{ name: "vip" }, { name: "event" }],
        notes: "Met at the meetup\nwants a demo",
        lastInteractionAt: new Date("2026-11-10T12:00:00Z"),
        followUpAt: null,
        createdAt: new Date("2026-11-01T08:00:00Z"),
        aiSummary: null,
      },
    ]);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    const parsed = parseLeadsCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.candidates[0]).toMatchObject({
      fullName: "'=HYPERLINK(\"http://evil\")",
      company: "Acme, Inc.",
      status: "INTERESTED",
      source: "MANUAL",
      tags: ["vip", "event"],
      notes: "Met at the meetup\nwants a demo",
    });
    expect(parsed.candidates[0].lastInteractionAt?.toISOString().slice(0, 10)).toBe("2026-11-10");
    expect(parsed.candidates[0].followUpAt).toBeNull();
  });
});

describe("lead helpers", () => {
  it("parses statuses and tag lists", () => {
    expect(parseLeadStatus("not interested")).toBe("NOT_INTERESTED");
    expect(parseLeadStatus("Converted")).toBe("CONVERTED");
    expect(parseLeadStatus("hot")).toBeNull();
    expect(parseTagList("vip, VIP; #event | ")).toEqual(["vip", "event"]);
  });

  it("builds follow-up filters (due includes overdue)", () => {
    const now = new Date("2026-11-19T10:00:00Z");
    expect(buildLeadWhere("u1", { followUp: "due" }, now).followUpAt).toEqual({ lte: new Date("2026-11-19T23:59:59.999Z") });
    expect(buildLeadWhere("u1", { followUp: "none" }, now).followUpAt).toBeNull();
    const where = buildLeadWhere("u1", { status: "NEW", tag: "vip", search: "acme" }, now);
    expect(where).toMatchObject({ userId: "u1", deletedAt: null, status: "NEW", tags: { some: { name: "vip" } } });
    expect(where.OR).toHaveLength(6);
  });
});
