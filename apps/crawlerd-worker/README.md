# @logbeam/crawlerd-worker

Runs the Go AI crawler service ([`services/crawlerd`](../../services/crawlerd/README.md)) on Cloudflare Containers. The Worker (`src/index.ts`) sends each request to one of two containers, picked at random (`crawlerd-0`, `crawlerd-1`). Each container is a Durable Object with a container (`scheduling_policy: "durable_object"`): it starts the container on the first request, waits until `/healthz` answers, then forwards. A container sleeps after 10 minutes without requests and starts again on the next one, so the first request after a quiet spell is slower.

- **Image:** `services/crawlerd/Dockerfile`, built from the repository root by `wrangler deploy`, which needs Docker on the machine that deploys (GitHub's Ubuntu runners have it).
- **Settings:** Worker secrets (`wrangler secret put NAME`), handed to the container as environment variables when it starts: `DATABASE_URL` (the direct Postgres address; the container is outside Hyperdrive), `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, and optionally `CLICKHOUSE_DATABASE` and `LOGBEAM_KEY_CACHE_MS`. A container keeps the settings it started with until it sleeps or the Worker is deployed again. Without `DATABASE_URL` or `CLICKHOUSE_URL` the Worker answers `503`.
- **Network:** the container has internet access, because Postgres and ClickHouse Cloud are outside Cloudflare.
- `pnpm cf:dev` runs it locally (needs Docker); `pnpm cf:deploy` ships it.
