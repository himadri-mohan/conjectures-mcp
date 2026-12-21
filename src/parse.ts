import { CANONICAL_URL_PREFIX, type Conjecture, type ConjectureBlock, type ParsedConjectureList } from "./types.js";

const HEADER_RE = /^(\d+)\s+conjectures, each with its number and title:\s*$/i;
const LIST_LINE_RE = /^(\d+)\t(.+)$/;

export function canonicalUrl(number: string | number): string {
  return `${CANONICAL_URL_PREFIX}${String(number)}`;
}

export function normalizeConjectureNumber(value: string | number): string {
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value < 1) {
      throw new Error(`Invalid conjecture number: ${value}`);
    }
    return String(value);
  }

  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid conjecture number: ${value}`);
  }
  const asInt = Number(trimmed);
  if (!Number.isInteger(asInt) || asInt < 1) {
    throw new Error(`Invalid conjecture number: ${value}`);
  }
  return String(asInt);
}

export function parseConjectureList(text: string): ParsedConjectureList {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  if (lines.length === 0) {
    throw new Error("Conjecture list response was empty");
  }

  const header = lines[0] ?? "";
  const headerMatch = HEADER_RE.exec(header);
  if (!headerMatch) {
    throw new Error(`Unrecognized conjecture list header: ${header}`);
  }

  const declaredCount = Number(headerMatch[1]);
  const items = [];
  const seen = new Set<string>();

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (line.trim() === "") {
      continue;
    }
    const match = LIST_LINE_RE.exec(line);
    if (!match) {
      throw new Error(`Malformed conjecture list line ${i + 1}: ${line}`);
    }
    const number = normalizeConjectureNumber(match[1] ?? "");
    const title = (match[2] ?? "").trim();
    if (!title) {
      throw new Error(`Conjecture #${number} is missing a title`);
    }
    if (seen.has(number)) {
      throw new Error(`Duplicate conjecture number in list: ${number}`);
    }
    seen.add(number);
    items.push({
      number,
      title,
      url: canonicalUrl(number),
    });
  }

  return { header, declaredCount, items };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBlock(value: unknown, index: number): ConjectureBlock {
  if (!isRecord(value)) {
    throw new Error(`Conjecture block ${index} is not an object`);
  }
  if (typeof value.section !== "string" || typeof value.markdown !== "string") {
    throw new Error(`Conjecture block ${index} is missing section or markdown`);
  }
  const block: ConjectureBlock = {
    section: value.section,
    markdown: value.markdown,
  };
  if (typeof value.heading === "string" && value.heading.length > 0) {
    block.heading = value.heading;
  }
  return block;
}

export function parseConjecture(value: unknown): Conjecture {
  if (!isRecord(value)) {
    throw new Error("Conjecture response was not a JSON object");
  }

  const number = normalizeConjectureNumber(
    typeof value.number === "number" || typeof value.number === "string" ? value.number : "",
  );

  if (typeof value.version !== "number" || !Number.isFinite(value.version)) {
    throw new Error(`Conjecture #${number} is missing a numeric version`);
  }
  if (typeof value.status !== "string") {
    throw new Error(`Conjecture #${number} is missing status`);
  }
  if (typeof value.being_tested !== "boolean") {
    throw new Error(`Conjecture #${number} is missing being_tested`);
  }
  if (typeof value.published !== "string") {
    throw new Error(`Conjecture #${number} is missing published`);
  }
  if (typeof value.title !== "string") {
    throw new Error(`Conjecture #${number} is missing title`);
  }
  if (!Array.isArray(value.blocks)) {
    throw new Error(`Conjecture #${number} is missing blocks`);
  }

  const url = typeof value.url === "string" && value.url.length > 0 ? value.url : canonicalUrl(number);

  return {
    number,
    version: value.version,
    status: value.status,
    being_tested: value.being_tested,
    published: value.published,
    url,
    title: value.title,
    blocks: value.blocks.map((block, index) => parseBlock(block, index)),
  };
}
