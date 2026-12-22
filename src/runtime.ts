import { ConjecturesApi } from "./api.js";
import { DiskCache } from "./cache.js";
import { Catalog } from "./catalog.js";
import { loadConfig, type AppConfig } from "./config.js";
import { RateLimiter } from "./rate-limit.js";

export function createCatalog(config: AppConfig = loadConfig()): Catalog {
  const cache = new DiskCache({ cacheDir: config.cacheDir, ttlMs: config.ttlMs });
  const rateLimiter = new RateLimiter({ minIntervalMs: config.minIntervalMs });
  const api = new ConjecturesApi({
    apiBase: config.apiBase,
    userAgent: config.userAgent,
    rateLimiter,
  });
  return new Catalog(cache, api);
}
