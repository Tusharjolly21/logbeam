# @logbeam/mcp

Read-only [MCP](https://modelcontextprotocol.io) server for LogBeam analytics, so Claude, Cursor, Codex and other MCP clients can answer questions like "where are my visitors coming from?" for the sites a user chooses.

## Tools

All tools are annotated `readOnlyHint: true`. Nothing can change data.

| Tool | Answers |
|---|---|
| `list_sites` | Sites this token can read, with ids. |
| `get_traffic_overview` | Visitors and pageviews, change vs previous period, time series. |
| `get_top_pages` | Most visited paths. |
| `get_traffic_sources` | Entry referrer per visitor-day, `(direct)` for none, with shares. |

Period: `period` = `today | yesterday | 7d | 30d | 90d` (default `7d`), or `from` + `to` as inclusive UTC days.

## Access

Every request carries `Authorization: Bearer lb_at_…`, a workspace access token from `@logbeam/access-tokens`:

- Scoped to an explicit list of sites. Other sites answer "not found", same as ids that do not exist.
- Only the SHA-256 hash is stored. Shown once at creation.
- Revocable; checked on every request, so revocation is immediate. Optional expiry (1 to 365 days).
- Stops working if its creator leaves the workspace. Sites deleted later drop out of its list.
- Rate limited per token (120 requests/minute by default; pass a shared limiter for multi-instance deploys).

## Design

The package holds no SQL. It depends on ports (`AnalyticsReader`, `SiteCatalog`, `Authenticator` in `src/ports.ts`); the app implements them with its existing query layer and stores. `createMcpHandler` returns a `(Request) => Promise<Response>` Streamable HTTP endpoint (stateless, JSON responses), which mounts in a Next.js route handler or a Worker.

## Connecting a client (once mounted at `/api/mcp`)

Claude Code:

```sh
claude mcp add --transport http logbeam https://app.logbeam.io/api/mcp --header "Authorization: Bearer lb_at_..."
```

Cursor (`~/.cursor/mcp.json`):

```json
{ "mcpServers": { "logbeam": { "url": "https://app.logbeam.io/api/mcp", "headers": { "Authorization": "Bearer lb_at_..." } } } }
```

Claude.ai and Claude Desktop custom connectors need OAuth, which is a follow-up.
