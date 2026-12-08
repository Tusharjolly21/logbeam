# importd

Go service that imports exports from other analytics tools into a LogBeam site, so its reports start before LogBeam did. Supported today: **Umami** (CSV of `website_event` joined with `session`), **PostHog** (JSON Lines events export, plain or gzip) and **Plausible** (the ZIP of daily totals from its CSV export).

**Why a separate Go service?** Exports are large files that must be read as a stream, mapped row by row and written to ClickHouse in big batches. A Go binary does that in constant memory with no request time limit, which a Worker cannot. The dashboard side (starting an import, the list, undo) stays in the TypeScript app.

## How an import runs

1. The site's Import page (`/dashboard/<site>/settings/import`) creates a `site_imports` row (status `awaiting_upload`) and a one-hour upload token signed with `LOGBEAM_IMPORT_SECRET`.
2. The browser uploads the file straight to `POST /v1/imports/<import id>` with `Authorization: Bearer <token>` and `X-File-Name` (percent-encoded).
3. importd claims the row (`running`; one running import per site), finds the **cutoff**: the first day LogBeam collected events for the site itself. Rows on or after that day are left out (`rows_overlap`), so nothing counts twice.
4. It reads the upload as it arrives (gzip is detected by its magic bytes), maps each row to LogBeam's event shape, and inserts batches of 10,000 rows tagged with `import_id`. Progress counters are written to Postgres after each batch, so the page shows them live.
5. It answers `200 {"status":"done", "rows_read", "rows_imported", "rows_skipped", "rows_overlap"}`, or a `4xx/5xx` with `{"status":"failed","error":"<sentence for people>"}`. Either way the row ends `done` or `failed`.

Event ids are derived from the source, site and the source's own event id, so importing the same file twice stores the same ids, and reports (which count `uniqExact(event_id)`) do not double count.

**Plausible** exports daily totals per page, source, country and so on, not single events, so its imports take another path (`internal/daily`). The ZIP is written to a temporary file (a ZIP needs random access), its `imported_visitors` file gives the span of days, and importd asks ClickHouse which of those days the site already has: events, collected or imported, or earlier imported totals, counted in the site's time zone. Those days are left out whole (`rows_overlap` counts days); every other line becomes rows of `imported_daily` (`db/clickhouse/004_imported_daily.sql`), with values mapped to the labels the collector stores (referrer hosts, `desktop`/`mobile`/`tablet`, browser and OS names, event names). For these imports `rows_imported` counts days stored and `rows_read`/`rows_skipped` count CSV lines.

**Undo** is done by the web app: it deletes `WHERE site_id = … AND import_id = …` in ClickHouse and marks the row `undone`.

Errors before an import is claimed are codes: `401 invalid_token`, `409 import_not_waiting` (token already used), `409 import_running` (another import of the site is running), `503 unavailable`.

## Getting the export files

**Umami (self-hosted, PostgreSQL).** Run this with `psql`, with the site's website id (Settings, Websites, Edit):

```sql
\copy (
  SELECT e.event_id, e.session_id, e.visit_id, e.created_at, e.hostname,
         e.url_path, e.url_query, e.referrer_domain,
         e.utm_source, e.utm_medium, e.utm_campaign, e.utm_content, e.utm_term,
         e.event_type, e.event_name,
         s.browser, s.os, s.device, s.country, s.distinct_id
  FROM website_event e JOIN session s ON s.session_id = e.session_id
  WHERE e.website_id = 'YOUR-WEBSITE-ID'
  ORDER BY e.created_at
) TO 'umami-events.csv' WITH CSV HEADER
```

Columns are matched by name in any order; only `session_id`, `created_at`, `url_path` and `event_type` are required. Older Umami versions lack the `utm_` and `hostname` columns: leave them out, and campaigns are read from `url_query`. Page views (type 1) and custom events (type 2) are imported; other types are skipped.

**Plausible.** In the site's settings, Imports & Exports, choose Export to CSV. Plausible emails a link to a ZIP; upload it as it is. Files LogBeam has no report for (custom properties) are ignored.

**PostHog.** Add an S3 batch export of events in JSON Lines format (Data pipelines, Destinations) and upload the files one at a time. `$pageview` and custom events are imported; PostHog's own `$` events (autocapture, `$pageleave`, ...) are skipped.

## Configuration

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | Postgres with `db/postgres/001`, `002`, `009`, `024` and `027` applied |
| `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, `CLICKHOUSE_DATABASE` | Where `events` lives, with `db/clickhouse/003_events_import_id.sql` and `004_imported_daily.sql` applied. The user needs INSERT on `events` and `imported_daily`, and SELECT on both (to find days the site has) |
| `LOGBEAM_IMPORT_SECRET` | At least 32 characters; the same value as on the web app |
| `LOGBEAM_APP_ORIGINS` | Comma-separated dashboard origins allowed to upload from the browser, e.g. `https://logbeam.io` |
| `LOGBEAM_IMPORT_MAX_MB` | Largest upload in MB (default 95, because Cloudflare refuses request bodies over 100 MB; up to 10240 when self-hosted) |
| `PORT` | Default 8789 |

At start, importd marks any import still `running` as failed: only one importd runs, so such an import belonged to a process that is gone.

## Cloudflare

The hosted cloud runs this image on Cloudflare Containers behind [`apps/importd-worker`](../../apps/importd-worker/README.md), at `import.logbeam.io`.

## Develop

```sh
cd services/importd
go test ./...                                   # the Postgres test is skipped without TEST_DATABASE_URL
TEST_DATABASE_URL=postgres://… go test ./...    # runs the real migrations in a throwaway schema
go run ./cmd/importd
```

A new source of events is one file in `internal/sources` implementing `Reader`, plus a case in `readerFor` (`internal/server`) and in the web app's `IMPORT_SOURCES`. A source of daily totals implements `DailyReader` instead and is listed in the web app's daily sources (`importsDays`).

## Not built yet

Google Analytics 4. It has no file export of its own; reading it means the Google Analytics Data API with the site owner's Google sign-in, which writes into the same `imported_daily` table.
