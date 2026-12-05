# @logbeam/collector

Receives events at `POST /v1/events` and purchases at `POST /v1/revenue` (see the root README). The handler (`src/collect.ts`) is fetch-style, so it can run on a Worker; `src/server.ts` runs it on plain Node.

## Run

```sh
pnpm --filter @logbeam/collector build
DATABASE_URL=postgres://… CLICKHOUSE_URL=http://localhost:8123 LOGBEAM_HASH_SECRET=<32+ random chars> \
  pnpm --filter @logbeam/collector start
```

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | Postgres with `db/postgres/001`–`003` and `007` applied. Sites and revenue keys are looked up here |
| `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, `CLICKHOUSE_DATABASE` | Where events are inserted (`logbeam.events`) |
| `LOGBEAM_HASH_SECRET` | Secret for the cookieless visitor hash, at least 32 characters |
| `LOGBEAM_BILLING=1` | Enforce plan limits (hosted cloud). Off by default, so self-hosted installs have no caps. Turn it on together with billing in the web app (the `DODO_*` variables) |
| `LOGBEAM_SITE_CACHE_MS` | How long a site is cached (default 60000) |
| `LOGBEAM_TRUST_PROXY=1` | Trust `x-forwarded-for` / `cf-connecting-ip` from a proxy in front. Otherwise the socket address is used |
| `PORT` | Default 8787. `GET /healthz` answers `ok` |

## Site lookup

The project key in each request is resolved through a cache (`createSiteLookup` in `packages/sites`), so events cost no database query:

- A site is cached for 60 seconds. New sites work at once; a deleted site, or changed allowed origins or mode, takes effect within that time.
- Unknown keys are cached for 30 seconds, and malformed keys never reach the database.
- If Postgres is down, cached sites keep working; an uncached key gets `503` with `retry-after` so the browser retries.

Revenue keys go through the same kind of cache (`revenueKeyLookupSource`). Revenue is never held back by plan limits, so a paid order is always recorded.

Plan limits use billing's quota gate, cached per workspace for a minute; it fails open if billing lookups error.
