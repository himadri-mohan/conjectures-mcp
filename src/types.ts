export const DISCLAIMER =
  "This entry is an unconfirmed, non-peer-reviewed basic biology hypothesis from the Claude Conjectures catalog. It is not established scientific consensus and should not be treated as peer-reviewed fact.";

export const CANONICAL_URL_PREFIX = "https://conjectures.claude.com/c/";

export interface ConjectureListItem {
  number: string;
  title: string;
  url: string;
}

export interface ParsedConjectureList {
  header: string;
  declaredCount: number;
  items: ConjectureListItem[];
}

export interface ConjectureBlock {
  section: string;
  heading?: string;
  markdown: string;
}

export interface Conjecture {
  number: string;
  version: number;
  status: string;
  being_tested: boolean;
  published: string;
  url: string;
  title: string;
  blocks: ConjectureBlock[];
}

export interface CachedRecord<T> {
  fetchedAt: number;
  data: T;
}

export interface ListResultItem {
  number: string;
  title: string;
  url: string;
  status?: string;
  being_tested?: boolean;
  version?: number;
}

export type SearchField = "title" | "summary" | "data" | "follow_ups" | "all";

export type SearchIndexMode = "full" | "titles";

export interface SearchHit {
  number: string;
  title: string;
  url: string;
  score: number;
  snippet: string;
  matched_fields: string[];
  status?: string;
  being_tested?: boolean;
  version?: number;
}

export class ConjectureNotFoundError extends Error {
  readonly number: string;

  constructor(number: string) {
    super(`Conjecture #${number} was not found`);
    this.name = "ConjectureNotFoundError";
    this.number = number;
  }
}

export class ConjectureApiError extends Error {
  readonly status: number;
  readonly url: string;

  constructor(message: string, status: number, url: string) {
    super(message);
    this.name = "ConjectureApiError";
    this.status = status;
    this.url = url;
  }
}
