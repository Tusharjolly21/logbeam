# crawlerd

Go service for the AI crawler report. A site's own server tells LogBeam about requests it served; `crawlerd` keeps the ones made by known AI crawlers (GPTBot, ClaudeBot, PerplexityBot, ...) and stores them in ClickHouse.

**Why a separate Go service?** Crawler traffic is a stream of small server-to-server batches, not browser events, so it does not share the collector's browser rules (CORS, origins, visitor hashing). A static Go binary with no runtime is easy to self-host, cheap to run next to ClickHouse, and keeps request parsing fast under bursts. The dashboard side stays in the TypeScript app.

Crawlers do not run JavaScript, so the tracking script never sees them. The site's server (or its CDN, edge function or log pipeline) has to report them.

## Endpoint

`POST /v1/crawlers` with `Authorization: Bearer lb_crawl_<43 characters>`:

```json
{ "requests": [
  { "url": "https://example.com/pricing?x=1", "user_agent": "…GPTBot/1.2…", "status": 200, "ts": "2026-12-05T10:00:00Z" }
] }
```

- 1 to 500 requests per call, body up to 1 MiB. `status` and `ts` (RFC 3339) are optional; `ts` defaults to now and must be within the last 7 days and not more than 5 minutes ahead.
- Only requests whose User-Agent is in the catalog (`internal/crawlers`) and whose host is the site's domain or its `www` form are stored. Everything else is counted as `ignored`.
- The query string and fragment are dropped. Nothing else about the requester (IP, headers) is read or stored.
- `202 {"accepted": n, "ignored": m}`. `400` bad body, `401` missing or unknown key, `413` too large, `503` with `Retry-After` when the lookup or the insert failed (send the batch again: each request has a stable id, so a retry is counted once).

A report with no AI crawler in it is answered `202` without looking the key up, so an unknown key only gets its `401` once there is something to store. When Postgres is down, a key seen since the service started keeps working from its last lookup.

`GET /healthz` answers `ok`.

## Configuration

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | Postgres with `db/postgres/001`, `002` and `013` applied (keys are looked up here, hashed) |
| `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, `CLICKHOUSE_DATABASE` | Where `crawler_requests` lives (`db/clickhouse/002_crawler_requests.sql`) |
| `LOGBEAM_KEY_CACHE_MS` | How long a key lookup is cached. Unset, every key is looked up again at six minutes past the hour, while the database is awake for the hourly jobs. A revoked key stops working within this time (an hour by default) |
| `PORT` | Default 8788 |

## Cloudflare

The hosted cloud runs this image on Cloudflare Containers, behind a small Worker in [`apps/crawlerd-worker`](../../apps/crawlerd-worker/README.md). The Worker builds this Dockerfile from the repository root and passes the settings above to the container when it starts.

## Develop

```sh
cd services/crawlerd
go test ./...                                   # the Postgres test is skipped without TEST_DATABASE_URL
TEST_DATABASE_URL=postgres://… go test ./...    # runs the real migrations in a throwaway schema
go run ./cmd/crawlerd
```

Add a crawler by adding one line to `catalog` in `internal/crawlers/crawlers.go` and a case to its test. A crawler is matched by its product token on word boundaries, longest token first.

## Not built yet

Key management in the dashboard (create, rotate, revoke `lb_crawl_` keys), the AI crawlers report page, framework snippets (Next.js middleware, Cloudflare Workers, Astro, SvelteKit, Nuxt, Express), per-plan retention for `crawler_requests`, and a per-key rate limit.
