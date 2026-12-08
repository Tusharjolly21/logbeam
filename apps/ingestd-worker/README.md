# @logbeam/ingestd-worker

Drains the `logbeam-events` Cloudflare Queue into ClickHouse through the Go ingestion service ([`services/ingestd`](../../services/ingestd/README.md)), which runs on Cloudflare Containers.

- **Queue consumer** (`src/consume.ts`): Cloudflare delivers up to 100 messages or 5 seconds' worth at a time. The Worker sends the whole batch to ingestd in one call and applies its answer per message: `ok` is acknowledged, `retry` is delivered again after 10 s, 20 s, 40 s… up to 15 minutes, and `reject` is copied to `logbeam-events-dlq` with the reason, then acknowledged. If ingestd cannot be reached at all, every message is retried. After 30 retries (about 6 hours of ClickHouse being down) Cloudflare moves a message to the dead-letter queue itself. Messages of an unknown shape go straight to the dead-letter queue.
- **Containers:** two ingestd containers (`ingestd-0`, `ingestd-1`), each a Durable Object with a container, started on the first batch and kept until 10 minutes without batches. The first batch after a quiet spell waits for the container to start; the queue simply holds events meanwhile.
- **No public address** (`workers_dev: false`, no routes). Events reach ingestd only through the queue.
- **Settings:** Worker secrets (`wrangler secret put NAME`), handed to the container when it starts: `INGESTD_TOKEN` (any 32+ random characters; the Worker sends it, the container checks it), `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, and optionally `CLICKHOUSE_DATABASE`. Without `INGESTD_TOKEN` or `CLICKHOUSE_URL` every batch is retried and the reason is logged.
- **Queues:** `logbeam-events` and `logbeam-events-dlq` must exist (`wrangler queues create <name>`); the deploy workflow creates them when missing. Look at set-aside events in the Cloudflare dashboard (Queues → logbeam-events-dlq).
- `pnpm cf:dev` runs it locally (needs Docker); `pnpm cf:deploy` ships it, building `services/ingestd/Dockerfile` from the repository root.
