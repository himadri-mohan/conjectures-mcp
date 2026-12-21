import { loadConfig } from "./config.js";
import { createCatalog } from "./runtime.js";
import { startStdioServer } from "./server.js";

const HELP = `conjectures-mcp — MCP server for the Claude Conjectures catalog

Usage:
  conjectures-mcp              Start the stdio MCP server
  conjectures-mcp sync         Refresh the local daily cache
  conjectures-mcp sync --force Re-fetch every entry even if still fresh
  conjectures-mcp --help       Show this help

Environment:
  CONJECTURES_CACHE_DIR         Cache directory (default: ~/.cache/conjectures-mcp)
  CONJECTURES_CACHE_TTL_MS      Cache TTL in milliseconds (default: 86400000)
  CONJECTURES_MIN_INTERVAL_MS   Minimum delay between API requests (default: 250)
  CONJECTURES_API_BASE          Override the conjectures API base URL
`;

export async function runCli(argv: string[] = process.argv.slice(2)): Promise<number> {
  const args = argv.filter((arg) => arg !== "--");
  if (args.includes("--help") || args.includes("-h") || args[0] === "help") {
    process.stdout.write(HELP);
    return 0;
  }

  if (args[0] === "sync") {
    const force = args.includes("--force");
    const catalog = createCatalog(loadConfig());
    const result = await catalog.sync({
      force,
      onProgress: (message) => {
        console.error(message);
      },
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return result.failed.length > 0 ? 1 : 0;
  }

  if (args.length > 0) {
    console.error(`Unknown command: ${args.join(" ")}\n`);
    process.stderr.write(HELP);
    return 1;
  }

  await startStdioServer(createCatalog(loadConfig()));
  return 0;
}
