import { describe, expect, it } from "vitest";
import { parseConjecture, parseConjectureList, normalizeConjectureNumber } from "../src/parse.js";
import { SAMPLE_LIST, sampleConjecture } from "./helpers.js";

describe("parseConjectureList", () => {
  it("parses the header and tab-separated rows, preserving catalog gaps", () => {
    const parsed = parseConjectureList(SAMPLE_LIST);
    expect(parsed.declaredCount).toBe(3);
    expect(parsed.header).toBe("3 conjectures, each with its number and title:");
    expect(parsed.items.map((item) => item.number)).toEqual(["1", "2", "4"]);
    expect(parsed.items.map((item) => item.number)).not.toContain("3");
    expect(parsed.items[0]).toEqual({
      number: "1",
      title: "Some stalked ciliates may assemble codons by splicing arrays",
      url: "https://conjectures.claude.com/c/1",
    });
  });

  it("does not invent missing numbers by iterating a numeric range", () => {
    const parsed = parseConjectureList(`2 conjectures, each with its number and title:
1\tFirst title
324\tLast title
`);
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[1]?.number).toBe("324");
    expect(parsed.items.some((item) => item.number === "16")).toBe(false);
  });

  it("rejects a missing header or malformed rows", () => {
    expect(() => parseConjectureList("1\tNo header")).toThrow(/header/i);
    expect(() =>
      parseConjectureList(`1 conjectures, each with its number and title:
1 no-tab title
`),
    ).toThrow(/Malformed/);
  });
});

describe("normalizeConjectureNumber", () => {
  it("accepts integers and numeric strings", () => {
    expect(normalizeConjectureNumber(25)).toBe("25");
    expect(normalizeConjectureNumber("025")).toBe("25");
    expect(normalizeConjectureNumber(" 4 ")).toBe("4");
  });

  it("rejects non-numeric values", () => {
    expect(() => normalizeConjectureNumber("abc")).toThrow(/Invalid/);
    expect(() => normalizeConjectureNumber(0)).toThrow(/Invalid/);
  });
});

describe("parseConjecture", () => {
  it("parses a JSON conjecture payload", () => {
    const parsed = parseConjecture(sampleConjecture({ number: "25" }));
    expect(parsed.number).toBe("25");
    expect(parsed.blocks[0]?.section).toBe("Summary");
    expect(parsed.url).toContain("/c/25");
  });
});
