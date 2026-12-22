import { describe, expect, it } from "vitest";
import { handleGetConjecture, handleListConjectures, handleSearchConjectures } from "../src/tools.js";
import { createMockFetch, createTestCatalog, parseToolJson } from "./helpers.js";

describe("list_conjectures", () => {
  it("returns catalog rows with gaps preserved and supports pagination", async () => {
    const { catalog } = await createTestCatalog();
    const result = await handleListConjectures(catalog, { limit: 2, offset: 1 });
    expect(result.isError).toBeUndefined();
    const payload = parseToolJson(result) as {
      total: number;
      items: Array<{ number: string; title: string; url: string }>;
    };
    expect(payload.total).toBe(3);
    expect(payload.items.map((item) => item.number)).toEqual(["2", "4"]);
    expect(payload.items[0]?.url).toBe("https://conjectures.claude.com/c/2");
  });

  it("filters by status, being_tested, and min_version using cached entries", async () => {
    const { catalog } = await createTestCatalog();
    await catalog.sync();

    const tested = parseToolJson(await handleListConjectures(catalog, { being_tested: true })) as {
      items: Array<{ number: string; being_tested?: boolean }>;
    };
    expect(tested.items.map((item) => item.number)).toEqual(["4"]);
    expect(tested.items[0]?.being_tested).toBe(true);

    const versioned = parseToolJson(await handleListConjectures(catalog, { min_version: 2 })) as {
      items: Array<{ number: string; version?: number }>;
    };
    expect(versioned.items.map((item) => item.number)).toEqual(["2"]);

    const status = parseToolJson(await handleListConjectures(catalog, { status: "conjecture" })) as {
      total: number;
    };
    expect(status.total).toBe(3);
  });
});

describe("get_conjecture", () => {
  it("returns structured metadata, canonical url, disclaimer, and optional section filters", async () => {
    const { catalog } = await createTestCatalog();
    const result = await handleGetConjecture(catalog, { number: 1, sections: ["Summary"] });
    expect(result.isError).toBeUndefined();
    const payload = parseToolJson(result) as {
      number: string;
      url: string;
      disclaimer: string;
      blocks: Array<{ section: string }>;
    };
    expect(payload.number).toBe("1");
    expect(payload.url).toBe("https://conjectures.claude.com/c/1");
    expect(payload.disclaimer).toMatch(/unconfirmed, non-peer-reviewed basic biology hypothesis/i);
    expect(payload.blocks).toHaveLength(1);
    expect(payload.blocks[0]?.section).toBe("Summary");
  });

  it("accepts string numbers and reports missing gap numbers such as #3", async () => {
    const { catalog } = await createTestCatalog();
    const found = await handleGetConjecture(catalog, { number: "4" });
    expect(found.isError).toBeUndefined();

    const missing = await handleGetConjecture(catalog, { number: 3 });
    expect(missing.isError).toBe(true);
    expect(missing.content[0]?.text).toMatch(/#3/);
    expect(missing.content[0]?.text).toMatch(/gaps/i);

    const alsoMissing = await handleGetConjecture(catalog, { number: "16" });
    expect(alsoMissing.isError).toBe(true);
  });
});

describe("search_conjectures", () => {
  it("uses title-index mode until the full cache is warmed", async () => {
    const { catalog } = await createTestCatalog();
    const result = await handleSearchConjectures(catalog, { query: "ciliates", fields: ["all"] });
    const payload = parseToolJson(result) as {
      index_mode: string;
      index_mode_note: string;
      results: Array<{ number: string; url: string; snippet: string }>;
    };
    expect(payload.index_mode).toBe("titles");
    expect(payload.index_mode_note).toMatch(/title-index mode/i);
    expect(payload.results[0]?.number).toBe("1");
    expect(payload.results[0]?.url).toBe("https://conjectures.claude.com/c/1");
    expect(payload.results[0]?.snippet.length).toBeGreaterThan(0);
  });

  it("runs ranked full-text search after sync and can filter being_tested", async () => {
    const { catalog } = await createTestCatalog();
    await catalog.sync();

    const summaryHit = parseToolJson(
      await handleSearchConjectures(catalog, { query: "twenty-third amino acid", fields: ["summary"] }),
    ) as {
      index_mode: string;
      results: Array<{ number: string; matched_fields: string[] }>;
    };
    expect(summaryHit.index_mode).toBe("full");
    expect(summaryHit.results[0]?.number).toBe("4");

    const filtered = parseToolJson(
      await handleSearchConjectures(catalog, {
        query: "amino",
        fields: ["title"],
        being_tested: true,
      }),
    ) as { results: Array<{ number: string }> };
    expect(filtered.results.map((hit) => hit.number)).toEqual(["4"]);
  });

  it("returns a tool error for an empty query", async () => {
    const { catalog } = await createTestCatalog({ fetchImpl: createMockFetch() });
    const result = await handleSearchConjectures(catalog, { query: "   " });
    expect(result.isError).toBe(true);
  });
});
