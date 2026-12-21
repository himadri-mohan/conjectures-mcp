import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ConjecturesApi } from "../src/api.js";
import { DiskCache } from "../src/cache.js";
import { Catalog } from "../src/catalog.js";
import { RateLimiter } from "../src/rate-limit.js";
import type { Conjecture } from "../src/types.js";

export const SAMPLE_LIST = `3 conjectures, each with its number and title:
1\tSome stalked ciliates may assemble codons by splicing arrays
2\tFrameshifted chloroplast genes in some algae may yield in-frame mRNAs
4\tSome soil bacteria may read the glutamate codon GAA as a 23rd amino acid
`;

export function sampleConjecture(overrides: Partial<Conjecture> = {}): Conjecture {
  const number = overrides.number ?? "1";
  return {
    number,
    version: 1,
    status: "conjecture",
    being_tested: false,
    published: "2026-12-17",
    url: `https://conjectures.claude.com/c/${number}`,
    title: "Some stalked ciliates may assemble codons by splicing arrays",
    blocks: [
      { section: "Summary", markdown: "Ciliates may splice tiny exons into codons." },
      { section: "Supporting evidence", heading: "Reads show arrays", markdown: "Sequencing reads reveal exon arrays." },
      { section: "Potential follow-ups", markdown: "Test whether ribosomes decode the spliced codons." },
      { section: "Data", heading: "Depositors' sequencing reads", markdown: "SRP000001" },
    ],
    ...overrides,
  };
}

export const ENTRIES: Record<string, Conjecture> = {
  "1": sampleConjecture(),
  "2": sampleConjecture({
    number: "2",
    title: "Frameshifted chloroplast genes in some algae may yield in-frame mRNAs",
    url: "https://conjectures.claude.com/c/2",
    version: 2,
    blocks: [
      { section: "Summary", markdown: "Chloroplast frameshifts may be corrected in algae." },
      { section: "Data", heading: "Algal assemblies", markdown: "GCA_000000001.1" },
    ],
  }),
  "4": sampleConjecture({
    number: "4",
    title: "Some soil bacteria may read the glutamate codon GAA as a 23rd amino acid",
    url: "https://conjectures.claude.com/c/4",
    being_tested: true,
    blocks: [
      { section: "Outcome", markdown: "**Being tested** *by* Anthropic" },
      { section: "Summary", markdown: "Soil bacteria may recode GAA as a twenty-third amino acid." },
      { section: "Potential follow-ups", markdown: "Identify the amino acid inserted at GAA codons." },
    ],
  }),
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export function textResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export function createMockFetch(options?: {
  listText?: string;
  entries?: Record<string, Conjecture>;
  onRequest?: (url: string) => void;
}): typeof fetch {
  const listText = options?.listText ?? SAMPLE_LIST;
  const entries = options?.entries ?? ENTRIES;
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    options?.onRequest?.(url);
    if (url.endsWith("/conjectures") || url.endsWith("/conjectures/")) {
      return textResponse(listText);
    }
    const match = url.match(/\/conjectures\/([^/?#]+)$/);
    const number = match?.[1];
    if (!number || !entries[number]) {
      return jsonResponse({ type: "error", error: { type: "not_found_error", message: "not found" } }, 404);
    }
    return jsonResponse(entries[number]);
  }) as typeof fetch;
}

export async function createTestCatalog(options?: {
  fetchImpl?: typeof fetch;
  ttlMs?: number;
  now?: () => number;
  cacheDir?: string;
}): Promise<{ catalog: Catalog; cache: DiskCache; cacheDir: string }> {
  const cacheDir = options?.cacheDir ?? (await mkdtemp(path.join(os.tmpdir(), "conjectures-mcp-")));
  const cache = new DiskCache({
    cacheDir,
    ttlMs: options?.ttlMs ?? 24 * 60 * 60 * 1000,
    now: options?.now,
  });
  const api = new ConjecturesApi({
    apiBase: "https://api.anthropic.com/v1/conjectures",
    userAgent: "conjectures-mcp-test",
    rateLimiter: new RateLimiter({ minIntervalMs: 0 }),
    fetchImpl: options?.fetchImpl ?? createMockFetch(),
    maxRetries: 0,
  });
  return { catalog: new Catalog(cache, api), cache, cacheDir };
}

export function parseToolJson(result: { content: Array<{ type: string; text?: string }> }): unknown {
  const text = result.content[0]?.text;
  if (!text) {
    throw new Error("Tool result had no text content");
  }
  return JSON.parse(text);
}
