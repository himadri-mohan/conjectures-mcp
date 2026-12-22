# conjectures-mcp

MCP server that exposes the [Claude Conjectures](https://conjectures.claude.com) catalog to Claude Desktop, Cursor, and other Model Context Protocol clients.

The server talks to the public Anthropic Conjectures API, keeps a local daily cache, and provides three read-only tools: `list_conjectures`, `get_conjecture`, and `search_conjectures`.

## Caveats

- Catalog entries are **unconfirmed, non-peer-reviewed basic biology hypotheses**. They are not established scientific consensus.
- Conjecture numbers have gaps (for example there is no `#3` or `#16`). Always list or search; do not assume every integer exists.
- The public list endpoint returns plain text, not JSON. This server parses that list rather than iterating a numeric range.
- Search uses full entry text only after the local cache has been warmed. Until then it searches titles and reports `index_mode: "titles"`.

## Requirements

- Node.js 18 or later

## Install

```bash
git clone https://github.com/himadri-mohan/conjectures-mcp.git
cd conjectures-mcp
npm install
npm run build
```

## Warm the local cache

The server caches the catalog list and fetched entries under `~/.cache/conjectures-mcp` with a 24-hour TTL. API requests are spaced by a short delay so a sync does not hammer the upstream service.

Refresh the full cache once per day:

```bash
npx conjectures-mcp sync
# or, from a local checkout:
npm run build && node dist/index.js sync
```

Force a refresh even if cached files are still fresh:

```bash
node dist/index.js sync --force
```

## MCP tools

| Tool | Purpose |
| --- | --- |
| `list_conjectures` | Browse the catalog. Optional filters: `status`, `being_tested`, `min_version`, `limit`, `offset`. |
| `get_conjecture` | Fetch one entry by `number` (string or integer). Optional `sections[]` limits returned blocks. Includes a disclaimer. |
| `search_conjectures` | Ranked search. Optional `fields` (`title`, `summary`, `data`, `follow_ups`, `all`), `status`, `being_tested`, and `limit`. |

`get_conjecture` returns an error for missing or unused numbers such as `#3`.

## Cursor

Add this to Cursor MCP settings (`~/.cursor/mcp.json` or project `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "conjectures": {
      "command": "node",
      "args": ["/absolute/path/to/conjectures-mcp/dist/index.js"]
    }
  }
}
```

If the package is installed globally or via `npx`:

```json
{
  "mcpServers": {
    "conjectures": {
      "command": "npx",
      "args": ["-y", "conjectures-mcp"]
    }
  }
}
```

## Claude Desktop

Add this to Claude Desktop's MCP config (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "conjectures": {
      "command": "node",
      "args": ["/absolute/path/to/conjectures-mcp/dist/index.js"]
    }
  }
}
```

Restart Claude Desktop after saving the file. Run `conjectures-mcp sync` first if you want full-text search immediately.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `CONJECTURES_CACHE_DIR` | `~/.cache/conjectures-mcp` | Local cache directory |
| `CONJECTURES_CACHE_TTL_MS` | `86400000` (24 hours) | Cache freshness window |
| `CONJECTURES_MIN_INTERVAL_MS` | `250` | Minimum delay between upstream API requests |
| `CONJECTURES_API_BASE` | `https://api.anthropic.com/v1/conjectures` | API base URL |

## Development

```bash
npm test
npm run build
```

`npm test` runs Vitest coverage for list parsing (header + gaps), cache TTL and disk persistence, and the three MCP tool handlers, including missing-number errors.

## License

MIT
