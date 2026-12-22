# conjectures-mcp

MCP server that exposes the [Claude Conjectures](https://conjectures.claude.com) catalog to Claude Desktop, Cursor, Claude Code, and other Model Context Protocol clients.

Run it with `npx -y conjectures-mcp`. The server talks to the public Anthropic Conjectures API, keeps a polite local daily cache, and provides three read-only tools: `list_conjectures`, `get_conjecture`, and `search_conjectures`.

## Caveats

- Catalog entries are **unconfirmed, non-peer-reviewed basic biology hypotheses**. They are not established scientific consensus, and they are **not medical or clinical advice**.
- Every result links back to the canonical catalog page at `https://conjectures.claude.com/c/{n}`. This package is a local index and cache for MCP clients. It is not a redistribution of Anthropic's full catalog prose as a standalone publication. Read the canonical page for the authoritative entry.
- Conjecture numbers have gaps (for example there is no `#3` or `#16`). Always list or search; do not assume every integer exists.
- The public list endpoint returns plain text, not JSON. This server parses that list rather than iterating a numeric range.
- Search uses full entry text only after the local cache has been warmed. Until then it searches titles and reports `index_mode: "titles"`.

## Requirements

- Node.js 20 or later

## Quick start

No clone or global install is required. `npx` downloads the package and starts the stdio server.

### Claude Desktop

Add this to Claude Desktop's MCP config (`claude_desktop_config.json`):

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

Restart Claude Desktop after saving the file.

### Cursor

Add this to Cursor MCP settings (`~/.cursor/mcp.json` or project `.cursor/mcp.json`):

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

### Claude Code

```bash
claude mcp add conjectures -- npx -y conjectures-mcp
```

## Local cache

The server caches the catalog list and fetched entries under `~/.cache/conjectures-mcp` (or `$XDG_CACHE_HOME/conjectures-mcp` when that variable is set). The cache is independent of the current working directory, so `npx conjectures-mcp` works from any folder. Cached records use a 24-hour TTL. API requests are spaced by a short delay so a sync does not hammer the upstream service.

Refresh the full cache once per day:

```bash
npx -y conjectures-mcp sync
```

Force a refresh even if cached files are still fresh:

```bash
npx -y conjectures-mcp sync --force
```

## MCP tools

| Tool | Purpose |
| --- | --- |
| `list_conjectures` | Browse the catalog. Optional filters: `status`, `being_tested`, `min_version`, `limit`, `offset`. Each row includes the canonical `https://conjectures.claude.com/c/{n}` URL. |
| `get_conjecture` | Fetch one entry by `number` (string or integer). Optional `sections[]` limits returned blocks. Includes a disclaimer and the canonical URL. |
| `search_conjectures` | Ranked search. Optional `fields` (`title`, `summary`, `data`, `follow_ups`, `all`), `status`, `being_tested`, and `limit`. Hits include the canonical URL. |

`get_conjecture` returns an error for missing or unused numbers such as `#3`.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `CONJECTURES_CACHE_DIR` | `~/.cache/conjectures-mcp` | Local cache directory |
| `XDG_CACHE_HOME` | `~/.cache` | Used for the default cache root when `CONJECTURES_CACHE_DIR` is unset |
| `CONJECTURES_CACHE_TTL_MS` | `86400000` (24 hours) | Cache freshness window |
| `CONJECTURES_MIN_INTERVAL_MS` | `250` | Minimum delay between upstream API requests |
| `CONJECTURES_API_BASE` | `https://api.anthropic.com/v1/conjectures` | API base URL |

## Local development

```bash
git clone https://github.com/himadri-mohan/conjectures-mcp.git
cd conjectures-mcp
npm install
npm test
npm run build
node dist/index.js
```

`npm test` runs Vitest coverage for list parsing (header + gaps), cache TTL and disk persistence, default cache location, and the three MCP tool handlers, including missing-number errors.

## Publishing

Maintainer release steps:

```bash
npm login
npm publish --access public
```

`prepublishOnly` runs `npm test && npm run build` before the package is published. The published tarball is limited to `dist/`, `README.md`, `LICENSE`, and `package.json`.

## License

MIT
