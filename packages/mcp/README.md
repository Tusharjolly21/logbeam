# @logbeam/mcp

[MCP](https://modelcontextprotocol.io) server for LogBeam analytics, so Claude, Cursor, Codex and other MCP clients can answer questions like "where are my visitors coming from?" for the sites a user chooses, and, with a token that allows it, add goals, funnels and chart notes. No tool can delete or change what exists.

## Tools

A client only sees the tools its token's scopes allow:

| Scope | Tools |
|---|---|
| `analytics:read` | `list_sites` and every `get_*` tool below (all `readOnlyHint: true`). |
| `analytics:write` | `create_goal`, `create_funnel`, `add_note` (`readOnlyHint: false`, `destructiveHint: false`). |
| `notes:write` | `list_sites` and `add_note` only, for deploy pipelines. |

| Tool | Answers |
|---|---|
| `list_sites` | Sites this token can read, with ids. |
| `get_traffic_overview` | Visitors, pageviews, sessions, bounce rate and median visit time, change vs previous period, time series. |
| `get_top_pages` | Most visited paths. |
| `get_traffic_sources` | Entry referrer per visitor-day, `(direct)` for none, with shares. |
| `get_breakdown` | Traffic by country, device, browser, os, hostname, page, entry/exit page, source or UTM tag. |
| `get_ai_traffic` | Visitors referred by AI assistants (share of all visitors), and AI crawler requests by bot, page and purpose. |
| `get_goals` | Every goal with converting visitors, conversions and conversion rate. |
| `get_funnels` | Every funnel (or one) with visitors per step, share of the first step and drop-off. |
| `get_custom_events` | Event names; then one event's property keys; then one property's values. |
| `get_revenue` | Net, gross, refunds, purchases, customers, change, revenue per visitor, first-touch attribution by source, landing page or campaign. |
| `get_recent_visitors` | Most recently active visitors with entry page, source, country and device. |
| `get_live_visitors` | Who is on the site right now: live count, pages and countries now, a per-minute count for 30 minutes, and each recent visitor's path with every page-to-page move. |
| `get_notes` | Chart notes (launches, deploys, campaigns) on the days of the window. |
| `create_goal` | Adds a page or custom event goal. Counts past traffic too. |
| `create_funnel` | Adds a funnel of 2 to 8 page or event steps. |
| `add_note` | Pins a note to a day (default today). The same note twice is kept once. |

Writes go through the app's own validation (`AnalyticsWriter` port), so they follow the same rules and limits as the dashboard's forms, and its error messages come back as tool errors.

Period: `period` = `today | yesterday | 7d | 30d | 90d` (default `7d`), or `from` + `to` as inclusive UTC days.

## Access

Every request carries `Authorization: Bearer lb_at_…`, a workspace access token from `@logbeam/access-tokens`:

- Scoped to an explicit list of sites. Other sites answer "not found", same as ids that do not exist.
- Only the SHA-256 hash is stored. Shown once at creation.
- Revocable; checked on every request, so revocation is immediate. Optional expiry (1 to 365 days).
- Stops working if its creator leaves the workspace. Sites deleted later drop out of its list. Its write scopes are dropped while its creator is a viewer.
- Rate limited per token (120 requests/minute by default; pass a shared limiter for multi-instance deploys).

## Design

The package holds no SQL. It depends on ports (`AnalyticsReader`, `AnalyticsWriter`, `SiteCatalog`, `Authenticator` in `src/ports.ts`); the app implements them with its existing query layer and stores. `createMcpHandler` returns a `(Request) => Promise<Response>` Streamable HTTP endpoint (stateless, JSON responses), which mounts in a Next.js route handler or a Worker.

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
