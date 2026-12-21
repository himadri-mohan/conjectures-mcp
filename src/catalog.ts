import { ConjecturesApi } from "./api.js";
import { DiskCache } from "./cache.js";
import {
  documentFromConjecture,
  documentFromListItem,
  searchDocuments,
  type SearchDocument,
} from "./search.js";
import {
  ConjectureNotFoundError,
  DISCLAIMER,
  type Conjecture,
  type ConjectureListItem,
  type ListResultItem,
  type ParsedConjectureList,
  type SearchField,
  type SearchHit,
  type SearchIndexMode,
} from "./types.js";
import { normalizeConjectureNumber } from "./parse.js";

export interface ListOptions {
  status?: string;
  being_tested?: boolean;
  min_version?: number;
  limit?: number;
  offset?: number;
}

export interface GetOptions {
  number: string | number;
  sections?: string[];
}

export interface SearchOptions {
  query: string;
  fields?: SearchField[];
  status?: string;
  being_tested?: boolean;
  limit?: number;
}

export interface SyncResult {
  cacheDir: string;
  listed: number;
  fetched: number;
  skippedFresh: number;
  missing: string[];
  failed: Array<{ number: string; error: string }>;
}

export class Catalog {
  constructor(
    private readonly cache: DiskCache,
    private readonly api: ConjecturesApi,
  ) {}

  async getList(options?: { forceRefresh?: boolean }): Promise<ParsedConjectureList> {
    if (!options?.forceRefresh) {
      const cached = await this.cache.getFreshList();
      if (cached) {
        return cached;
      }
    }
    const list = await this.api.fetchList();
    await this.cache.writeList(list);
    return list;
  }

  async getEntry(numberInput: string | number, options?: { forceRefresh?: boolean }): Promise<Conjecture> {
    const number = normalizeConjectureNumber(numberInput);
    const list = await this.getList();
    const known = list.items.some((item) => item.number === number);
    if (!known) {
      throw new ConjectureNotFoundError(number);
    }

    if (!options?.forceRefresh) {
      const cached = await this.cache.getFreshEntry(number);
      if (cached) {
        return cached;
      }
    }

    try {
      const entry = await this.api.fetchEntry(number);
      await this.cache.writeEntry(entry);
      return entry;
    } catch (error) {
      if (error instanceof ConjectureNotFoundError) {
        throw error;
      }
      const stale = await this.cache.readEntry(number);
      if (stale) {
        return stale.data;
      }
      throw error;
    }
  }

  async listConjectures(options: ListOptions = {}): Promise<{
    total: number;
    offset: number;
    limit: number;
    items: ListResultItem[];
  }> {
    const list = await this.getList();
    const needsMetadata =
      options.status !== undefined || options.being_tested !== undefined || options.min_version !== undefined;

    const hydrated: ListResultItem[] = [];
    for (const item of list.items) {
      const cached = await this.cache.readEntry(item.number);
      const fresh = cached && this.cache.isFresh(cached.fetchedAt) ? cached.data : undefined;
      const entry = needsMetadata ? (fresh ?? (await this.safeGetEntry(item.number))) : fresh;
      if (needsMetadata && !entry) {
        continue;
      }
      if (entry) {
        if (options.status !== undefined && entry.status !== options.status) {
          continue;
        }
        if (options.being_tested !== undefined && entry.being_tested !== options.being_tested) {
          continue;
        }
        if (options.min_version !== undefined && entry.version < options.min_version) {
          continue;
        }
      }

      const result: ListResultItem = {
        number: item.number,
        title: item.title,
        url: item.url,
      };
      if (entry) {
        result.status = entry.status;
        result.being_tested = entry.being_tested;
        result.version = entry.version;
      }
      hydrated.push(result);
    }

    const offset = Math.max(0, options.offset ?? 0);
    const limit = Math.min(Math.max(1, options.limit ?? 50), 1000);
    return {
      total: hydrated.length,
      offset,
      limit,
      items: hydrated.slice(offset, offset + limit),
    };
  }

  async getConjecture(options: GetOptions): Promise<{
    number: string;
    version: number;
    status: string;
    being_tested: boolean;
    published: string;
    url: string;
    title: string;
    disclaimer: string;
    blocks: Conjecture["blocks"];
  }> {
    const entry = await this.getEntry(options.number);
    const requested = options.sections?.map((section) => section.trim()).filter(Boolean) ?? [];
    const blocks =
      requested.length === 0
        ? entry.blocks
        : entry.blocks.filter((block) =>
            requested.some((section) => block.section.toLowerCase() === section.toLowerCase()),
          );

    return {
      number: entry.number,
      version: entry.version,
      status: entry.status,
      being_tested: entry.being_tested,
      published: entry.published,
      url: entry.url,
      title: entry.title,
      disclaimer: DISCLAIMER,
      blocks,
    };
  }

  async searchConjectures(options: SearchOptions): Promise<{
    query: string;
    index_mode: SearchIndexMode;
    index_mode_note: string;
    total: number;
    results: SearchHit[];
  }> {
    const query = options.query.trim();
    if (!query) {
      throw new Error("query must be a non-empty string");
    }

    const fields = options.fields && options.fields.length > 0 ? options.fields : (["all"] as SearchField[]);
    const limit = Math.min(Math.max(1, options.limit ?? 10), 50);
    const list = await this.getList();
    const warmed = await this.isFullyWarmed(list.items);
    const indexMode: SearchIndexMode = warmed ? "full" : "titles";

    const documents: SearchDocument[] = [];
    if (indexMode === "full") {
      for (const item of list.items) {
        const entry = await this.cache.getFreshEntry(item.number);
        if (!entry) {
          continue;
        }
        if (options.status !== undefined && entry.status !== options.status) {
          continue;
        }
        if (options.being_tested !== undefined && entry.being_tested !== options.being_tested) {
          continue;
        }
        documents.push(documentFromConjecture(entry, fields));
      }
    } else {
      for (const item of list.items) {
        documents.push(documentFromListItem(item));
      }
    }

    const results = searchDocuments(documents, query, limit);
    const filtersNeedFullCache = options.status !== undefined || options.being_tested !== undefined;
    let note =
      indexMode === "full"
        ? "Searched the warmed local cache of full conjecture entries."
        : "Full entries are not fully warmed in the local cache, so search ran in title-index mode. Run `conjectures-mcp sync` to enable full-text search over summaries, data, and follow-ups.";
    if (indexMode === "titles" && filtersNeedFullCache) {
      note += " status and being_tested filters were ignored because they require a warmed full-entry cache.";
    }
    return {
      query,
      index_mode: indexMode,
      index_mode_note: note,
      total: results.length,
      results,
    };
  }

  async sync(options?: { force?: boolean; onProgress?: (message: string) => void }): Promise<SyncResult> {
    const log = options?.onProgress ?? (() => undefined);
    const force = options?.force ?? false;
    log(`Refreshing conjecture list into ${this.cache.cacheDir}`);
    const list = await this.getList({ forceRefresh: true });
    let fetched = 0;
    let skippedFresh = 0;
    const missing: string[] = [];
    const failed: Array<{ number: string; error: string }> = [];

    for (const [index, item] of list.items.entries()) {
      if (!force) {
        const fresh = await this.cache.getFreshEntry(item.number);
        if (fresh) {
          skippedFresh += 1;
          continue;
        }
      }

      try {
        await this.getEntry(item.number, { forceRefresh: true });
        fetched += 1;
      } catch (error) {
        if (error instanceof ConjectureNotFoundError) {
          missing.push(item.number);
        } else {
          failed.push({
            number: item.number,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      if ((index + 1) % 25 === 0 || index + 1 === list.items.length) {
        log(`Synced ${index + 1}/${list.items.length} catalog entries`);
      }
    }

    return {
      cacheDir: this.cache.cacheDir,
      listed: list.items.length,
      fetched,
      skippedFresh,
      missing,
      failed,
    };
  }

  private async isFullyWarmed(items: ConjectureListItem[]): Promise<boolean> {
    for (const item of items) {
      const fresh = await this.cache.getFreshEntry(item.number);
      if (!fresh) {
        return false;
      }
    }
    return items.length > 0;
  }

  private async safeGetEntry(number: string): Promise<Conjecture | undefined> {
    try {
      return await this.getEntry(number);
    } catch {
      return undefined;
    }
  }
}
