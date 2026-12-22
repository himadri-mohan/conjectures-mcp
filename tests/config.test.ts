import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { defaultCacheDir, loadConfig } from "../src/config.js";

describe("cache directory defaults", () => {
  it("stores the default cache under the home XDG cache dir, not cwd or node_modules", () => {
    const cacheDir = defaultCacheDir({});
    expect(cacheDir).toBe(path.join(os.homedir(), ".cache", "conjectures-mcp"));
    expect(path.isAbsolute(cacheDir)).toBe(true);
    expect(cacheDir.startsWith(`${os.homedir()}${path.sep}`)).toBe(true);
    expect(cacheDir.includes(`${path.sep}node_modules${path.sep}`)).toBe(false);
  });

  it("honors XDG_CACHE_HOME when CONJECTURES_CACHE_DIR is unset", () => {
    const cacheDir = defaultCacheDir({ XDG_CACHE_HOME: "/tmp/xdg-cache" });
    expect(cacheDir).toBe(path.join("/tmp/xdg-cache", "conjectures-mcp"));
  });

  it("keeps the CONJECTURES_CACHE_DIR override", () => {
    const config = loadConfig({
      CONJECTURES_CACHE_DIR: "/tmp/custom-conjectures-cache",
      XDG_CACHE_HOME: "/tmp/xdg-cache",
    });
    expect(config.cacheDir).toBe("/tmp/custom-conjectures-cache");
  });
});
