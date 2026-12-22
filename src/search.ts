import type { Conjecture, ConjectureListItem, SearchField, SearchHit } from "./types.js";

const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "that",
  "the",
  "to",
  "with",
]);

export interface SearchDocument {
  number: string;
  title: string;
  url: string;
  fields: Record<string, string>;
  status?: string;
  being_tested?: boolean;
  version?: number;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/g)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

function fieldTextForConjecture(entry: Conjecture, field: SearchField): string {
  if (field === "title") {
    return entry.title;
  }
  if (field === "all") {
    return [entry.title, ...entry.blocks.map((block) => `${block.section} ${block.heading ?? ""} ${block.markdown}`)].join(
      "\n",
    );
  }

  const sectionName =
    field === "summary" ? "summary" : field === "data" ? "data" : field === "follow_ups" ? "potential follow-ups" : "";

  return entry.blocks
    .filter((block) => block.section.toLowerCase() === sectionName)
    .map((block) => `${block.heading ?? ""} ${block.markdown}`)
    .join("\n");
}

export function documentFromListItem(item: ConjectureListItem): SearchDocument {
  return {
    number: item.number,
    title: item.title,
    url: item.url,
    fields: { title: item.title },
  };
}

export function documentFromConjecture(entry: Conjecture, fields: SearchField[]): SearchDocument {
  const selected = fields.includes("all") ? (["all"] as SearchField[]) : fields;
  const fieldMap: Record<string, string> = {};
  for (const field of selected) {
    fieldMap[field] = fieldTextForConjecture(entry, field);
  }
  if (!fieldMap.title && selected.includes("title") === false && !fields.includes("all")) {
    // keep title available for snippets even when searching other fields
    fieldMap.title = entry.title;
  }
  return {
    number: entry.number,
    title: entry.title,
    url: entry.url,
    fields: fieldMap,
    status: entry.status,
    being_tested: entry.being_tested,
    version: entry.version,
  };
}

function termFreq(tokens: string[]): Map<string, number> {
  const freq = new Map<string, number>();
  for (const token of tokens) {
    freq.set(token, (freq.get(token) ?? 0) + 1);
  }
  return freq;
}

function snippetAround(text: string, queryTokens: string[], radius = 140): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (!collapsed) {
    return "";
  }
  const lower = collapsed.toLowerCase();
  let index = -1;
  for (const token of queryTokens) {
    index = lower.indexOf(token);
    if (index >= 0) {
      break;
    }
  }
  if (index < 0) {
    return collapsed.slice(0, radius * 2);
  }
  const start = Math.max(0, index - radius);
  const end = Math.min(collapsed.length, index + radius);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < collapsed.length ? "…" : "";
  return `${prefix}${collapsed.slice(start, end).trim()}${suffix}`;
}

export function searchDocuments(
  documents: SearchDocument[],
  query: string,
  limit: number,
): SearchHit[] {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return [];
  }

  const docsTokens = documents.map((doc) => {
    const combined = Object.values(doc.fields).join("\n");
    const tokens = tokenize(combined);
    return { doc, tokens, freq: termFreq(tokens), length: tokens.length || 1 };
  });

  const avgLen = docsTokens.reduce((sum, item) => sum + item.length, 0) / Math.max(docsTokens.length, 1);
  const df = new Map<string, number>();
  for (const token of new Set(queryTokens)) {
    let count = 0;
    for (const item of docsTokens) {
      if (item.freq.has(token)) {
        count += 1;
      }
    }
    df.set(token, count);
  }

  const N = Math.max(documents.length, 1);
  const k1 = 1.2;
  const b = 0.75;
  const hits: SearchHit[] = [];

  for (const item of docsTokens) {
    let score = 0;
    const matched = new Set<string>();
    for (const token of queryTokens) {
      const tf = item.freq.get(token) ?? 0;
      if (tf === 0) {
        continue;
      }
      const docFreq = df.get(token) ?? 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const denom = tf + k1 * (1 - b + b * (item.length / avgLen));
      score += idf * ((tf * (k1 + 1)) / denom);

      for (const [field, text] of Object.entries(item.doc.fields)) {
        if (tokenize(text).includes(token)) {
          matched.add(field);
        }
      }
    }

    if (score <= 0) {
      continue;
    }

    const snippetSource =
      [...matched]
        .filter((field) => field !== "title")
        .map((field) => item.doc.fields[field] ?? "")
        .find((text) => text.trim().length > 0) ?? item.doc.title;

    const hit: SearchHit = {
      number: item.doc.number,
      title: item.doc.title,
      url: item.doc.url,
      score: Number(score.toFixed(4)),
      snippet: snippetAround(snippetSource, queryTokens),
      matched_fields: [...matched],
    };
    if (item.doc.status !== undefined) {
      hit.status = item.doc.status;
    }
    if (item.doc.being_tested !== undefined) {
      hit.being_tested = item.doc.being_tested;
    }
    if (item.doc.version !== undefined) {
      hit.version = item.doc.version;
    }
    hits.push(hit);
  }

  hits.sort((a, b) => b.score - a.score || Number(a.number) - Number(b.number));
  return hits.slice(0, limit);
}
