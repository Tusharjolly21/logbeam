# @logbeam/importd-worker

Runs the Go import service ([`services/importd`](../../services/importd/README.md)) on Cloudflare Containers at `import.logbeam.io`. The Worker (`src/index.ts`) sends every request to one container (`importd-0`, a Durable Object with a container): it starts the container on the first request, waits until `/healthz` answers, then forwards. One container is enough because imports are rare, and it lets importd treat any import still marked running at start as orphaned. The container sleeps after 10 minutes without requests.

- **Image:** `services/importd/Dockerfile`, built from the repository root by `wrangler deploy` (needs Docker).
- **Settings:** Worker secrets (`wrangler secret put NAME`), handed to the container when it starts: `DATABASE_URL` (the direct Postgres address; the container is outside Hyperdrive), `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, `LOGBEAM_IMPORT_SECRET` (the same value as the website's), `LOGBEAM_APP_ORIGINS` (`https://logbeam.io`), and optionally `CLICKHOUSE_DATABASE` and `LOGBEAM_IMPORT_MAX_MB`. Without a required one the Worker answers `503`.
- **Upload size:** Cloudflare refuses request bodies over 100 MB on the Workers Paid plan, so importd's default cap is 95 MB. People gzip larger exports or split them by date.
- `pnpm cf:dev` runs it locally (needs Docker); `pnpm cf:deploy` ships it.
