import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CachedRecord, Conjecture, ParsedConjectureList } from "./types.js";

export interface DiskCacheOptions {
  cacheDir: string;
  ttlMs: number;
  now?: () => number;
}

export class DiskCache {
  readonly cacheDir: string;
  readonly ttlMs: number;
  private readonly now: () => number;

  constructor(options: DiskCacheOptions) {
    this.cacheDir = options.cacheDir;
    this.ttlMs = options.ttlMs;
    this.now = options.now ?? Date.now;
  }

  listPath(): string {
    return path.join(this.cacheDir, "list.json");
  }

  entryPath(number: string): string {
    return path.join(this.cacheDir, "entries", `${number}.json`);
  }

  isFresh(fetchedAt: number, now = this.now()): boolean {
    return now - fetchedAt < this.ttlMs;
  }

  async ensureDirs(): Promise<void> {
    await mkdir(path.join(this.cacheDir, "entries"), { recursive: true });
  }

  async readList(): Promise<CachedRecord<ParsedConjectureList> | undefined> {
    return this.readJson<ParsedConjectureList>(this.listPath());
  }

  async writeList(data: ParsedConjectureList): Promise<CachedRecord<ParsedConjectureList>> {
    const record: CachedRecord<ParsedConjectureList> = { fetchedAt: this.now(), data };
    await this.writeJson(this.listPath(), record);
    return record;
  }

  async readEntry(number: string): Promise<CachedRecord<Conjecture> | undefined> {
    return this.readJson<Conjecture>(this.entryPath(number));
  }

  async writeEntry(entry: Conjecture): Promise<CachedRecord<Conjecture>> {
    const record: CachedRecord<Conjecture> = { fetchedAt: this.now(), data: entry };
    await this.writeJson(this.entryPath(entry.number), record);
    return record;
  }

  async getFreshList(): Promise<ParsedConjectureList | undefined> {
    const record = await this.readList();
    if (!record || !this.isFresh(record.fetchedAt)) {
      return undefined;
    }
    return record.data;
  }

  async getFreshEntry(number: string): Promise<Conjecture | undefined> {
    const record = await this.readEntry(number);
    if (!record || !this.isFresh(record.fetchedAt)) {
      return undefined;
    }
    return record.data;
  }

  private async readJson<T>(filePath: string): Promise<CachedRecord<T> | undefined> {
    try {
      const raw = await readFile(filePath, "utf8");
      const parsed = JSON.parse(raw) as CachedRecord<T>;
      if (typeof parsed?.fetchedAt !== "number" || parsed.data === undefined) {
        return undefined;
      }
      return parsed;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT") {
        return undefined;
      }
      throw error;
    }
  }

  private async writeJson(filePath: string, value: unknown): Promise<void> {
    await this.ensureDirs();
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmpPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
    await rename(tmpPath, filePath);
  }
}
