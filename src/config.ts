import os from "node:os";
import path from "node:path";

export const DEFAULT_API_BASE = "https://api.anthropic.com/v1/conjectures";
export const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_MIN_INTERVAL_MS = 250;
export const DEFAULT_USER_AGENT = "conjectures-mcp/0.1.0 (+https://github.com/himadri-mohan/conjectures-mcp)";

export interface AppConfig {
  cacheDir: string;
  ttlMs: number;
  minIntervalMs: number;
  apiBase: string;
  userAgent: string;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }
  return parsed;
}

export function defaultCacheDir(env: NodeJS.ProcessEnv = process.env): string {
  const xdgCacheHome = env.XDG_CACHE_HOME?.trim();
  const cacheRoot = xdgCacheHome || path.join(os.homedir(), ".cache");
  return path.join(cacheRoot, "conjectures-mcp");
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const cacheDir = env.CONJECTURES_CACHE_DIR?.trim() || defaultCacheDir(env);
  return {
    cacheDir,
    ttlMs: parsePositiveInt(env.CONJECTURES_CACHE_TTL_MS, DEFAULT_TTL_MS),
    minIntervalMs: parsePositiveInt(env.CONJECTURES_MIN_INTERVAL_MS, DEFAULT_MIN_INTERVAL_MS),
    apiBase: env.CONJECTURES_API_BASE?.trim() || DEFAULT_API_BASE,
    userAgent: env.CONJECTURES_USER_AGENT?.trim() || DEFAULT_USER_AGENT,
  };
}
