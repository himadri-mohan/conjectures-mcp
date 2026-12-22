import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import type { Catalog } from "./catalog.js";
import { handleGetConjecture, handleListConjectures, handleSearchConjectures } from "./tools.js";

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

export function createServer(catalog: Catalog): McpServer {
  const server = new McpServer(
    {
      name: "conjectures-mcp",
      version: "0.1.0",
    },
    {
      instructions:
        "Use list_conjectures to browse the Claude Conjectures catalog, search_conjectures to find entries by keyword, and get_conjecture to fetch one numbered hypothesis. Catalog numbers have gaps, so never assume every integer exists. These entries are unconfirmed, non-peer-reviewed basic biology hypotheses.",
    },
  );

  server.registerTool(
    "list_conjectures",
    {
      title: "List conjectures",
      description:
        "List Claude Conjectures catalog entries with optional filters for status, being_tested, and min_version. Returns number, title, canonical url, and metadata when available. Use search_conjectures for keyword lookup and get_conjecture for a single entry. Catalog numbers have gaps.",
      inputSchema: {
        status: z
          .string()
          .optional()
          .describe("Filter by conjecture status, for example 'conjecture'."),
        being_tested: z
          .boolean()
          .optional()
          .describe("If set, keep only entries whose being_tested flag matches this value."),
        min_version: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Keep only entries whose version is greater than or equal to this number."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(1000)
          .optional()
          .describe("Maximum number of entries to return. Defaults to 50."),
        offset: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Number of matching entries to skip. Defaults to 0."),
      },
      annotations: READ_ONLY,
    },
    async (args) => handleListConjectures(catalog, args),
  );

  server.registerTool(
    "get_conjecture",
    {
      title: "Get conjecture",
      description:
        "Fetch one Claude Conjecture by number, including structured metadata, canonical url, disclaimer, and markdown blocks. Optional sections[] limits the returned blocks by section name. Missing or unused numbers such as 3 return an error. Use list_conjectures or search_conjectures to discover valid numbers.",
      inputSchema: {
        number: z
          .union([z.string(), z.number().int()])
          .describe("Conjecture number as a string or integer, for example 25 or \"25\"."),
        sections: z
          .array(z.string())
          .optional()
          .describe(
            "Optional section names to include, such as Summary, Supporting evidence, Data, or Potential follow-ups.",
          ),
      },
      annotations: READ_ONLY,
    },
    async (args) => handleGetConjecture(catalog, args),
  );

  server.registerTool(
    "search_conjectures",
    {
      title: "Search conjectures",
      description:
        "Ranked full-text search over the local conjectures cache. Optional fields are title, summary, data, follow_ups, or all. If full entries are not warmed yet, search falls back to titles and reports index_mode=titles. Use get_conjecture to read a hit in full.",
      inputSchema: {
        query: z.string().min(1).describe("Keywords to search for."),
        fields: z
          .array(z.enum(["title", "summary", "data", "follow_ups", "all"]))
          .optional()
          .describe("Fields to search. Defaults to all when the full cache is warm."),
        status: z.string().optional().describe("Optional status filter. Requires a warmed full-entry cache."),
        being_tested: z
          .boolean()
          .optional()
          .describe("Optional being_tested filter. Requires a warmed full-entry cache."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe("Maximum number of ranked hits to return. Defaults to 10."),
      },
      annotations: READ_ONLY,
    },
    async (args) => handleSearchConjectures(catalog, args),
  );

  return server;
}

export async function startStdioServer(catalog: Catalog): Promise<void> {
  const server = createServer(catalog);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("conjectures-mcp running on stdio");
}
