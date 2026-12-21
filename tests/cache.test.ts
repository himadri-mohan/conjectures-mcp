import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DiskCache } from "../src/cache.js";
import { parseConjectureList } from "../src/parse.js";
import { SAMPLE_LIST, createMockFetch, createTestCatalog, sampleConjecture } from "./helpers.js";

describe("DiskCache", () => {
  it("persists the list and entries on disk and reloads them", async () => {
    const cacheDir = await mkdtemp(path.join(os.tmpdir(), "conjectures-cache-"));
    const cache = new DiskCache({ cacheDir, ttlMs: 60_000 });
    const list = parseConjectureList(SAMPLE_LIST);
    await cache.writeList(list);
    await cache.writeEntry(sampleConjecture());

    const reloaded = new DiskCache({ cacheDir, ttlMs: 60_000 });
    const cachedList = await reloaded.getFreshList();
    const cachedEntry = await reloaded.getFreshEntry("1");

    expect(cachedList?.items.map((item) => item.number)).toEqual(["1", "2", "4"]);
    expect(cachedEntry?.title).toContain("stalked ciliates");

    const raw = JSON.parse(await readFile(path.join(cacheDir, "entries", "1.json"), "utf8")) as {
      fetchedAt: number;
      data: { number: string };
    };
    expect(raw.data.number).toBe("1");
    expect(typeof raw.fetchedAt).toBe("number");
  });

  it("treats records older than the TTL as stale", async () => {
    let now = 1_000_000;
    const cacheDir = await mkdtemp(path.join(os.tmpdir(), "conjectures-ttl-"));
    const cache = new DiskCache({ cacheDir, ttlMs: 24 * 60 * 60 * 1000, now: () => now });
    await cache.writeList(parseConjectureList(SAMPLE_LIST));
    await cache.writeEntry(sampleConjecture());

    expect(await cache.getFreshList()).toBeDefined();
    expect(await cache.getFreshEntry("1")).toBeDefined();

    now += 24 * 60 * 60 * 1000;
    expect(await cache.getFreshList()).toBeUndefined();
    expect(await cache.getFreshEntry("1")).toBeUndefined();
    expect(await cache.readList()).toBeDefined();
    expect(await cache.readEntry("1")).toBeDefined();
  });

  it("reuses a fresh disk cache instead of refetching", async () => {
    const requests: string[] = [];
    const { catalog } = await createTestCatalog({
      fetchImpl: createMockFetch({ onRequest: (url) => requests.push(url) }),
    });

    await catalog.getList();
    await catalog.getEntry("1");
    expect(requests).toHaveLength(2);

    await catalog.getList();
    await catalog.getEntry("1");
    expect(requests).toHaveLength(2);
  });
});
