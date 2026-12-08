# ingestd

Go ingestion service. It takes batches of the collector's accepted events, checks them, and writes them into ClickHouse (`logbeam.events`) in large inserts. For every message in a batch it answers what the queue in front of it should do: store done, try again later, or set it aside.

**Why a separate Go service?** Ingestion is a long-running, high-throughput job that should keep state in memory between batches. The next stages (bot traffic patterns, sessions written at ingest, person merging on `identify`) need exactly that, which a short-lived edge Worker cannot give. A static Go binary is fast under bursts, cheap to run next to ClickHouse, and easy to self-host. The collector stays a TypeScript Worker at the edge, because that is the only place that sees the visitor's network.

## How events flow

**Cloud:** browser → collector Worker → Cloudflare Queue `logbeam-events` → [`apps/ingestd-worker`](../../apps/ingestd-worker/README.md) (queue consumer) → ingestd (Cloudflare Container) → ClickHouse. The collector answers `202` once the queue has the events, so a slow, sleeping or down ClickHouse no longer loses visits: the queue holds them and retries.

**Self-hosted:** browser → collector (Node) → in-memory write buffer → ingestd (when `INGESTD_URL` is set) → ClickHouse.

## Endpoint

`POST /v1/batches` with `Authorization: Bearer <INGESTD_TOKEN>`:

```json
{ "messages": [ { "id": "msg-1", "rows": [ { "event_id": "…", "site_id": "…", "ts": "2026-12-08T10:15:30.123Z", "type": "pageview", "path": "/", "props": {} } ] } ] }
```

Rows are the collector's `EventRow` (`apps/collector/src/collect.ts`). Answer `200`:

```json
{ "results": [ { "id": "msg-1", "status": "ok", "rows": 1 } ] }
```

| Status | Meaning | The queue then |
|---|---|---|
| `ok` | Rows stored | Acknowledges the message |
| `retry` | ClickHouse unreachable, overloaded, or refused the login | Delivers it again later |
| `reject` | It can never be stored as sent (a malformed row, or ClickHouse refuses a value), with the reason in `error` | Moves it to the dead-letter queue |

- All good rows of a batch go in **one** gzip-compressed insert (async insert, waiting for the flush, so `ok` means stored).
- If ClickHouse refuses a batch because of a bad value, the messages are halved until the bad ones are found, so one bad message never holds back the rest.
- Once ClickHouse is unreachable, the remaining messages are answered `retry` without more attempts.
- A retry can write rows an earlier, timed-out attempt already stored. That is harmless: the table and every report count each `event_id` once.
- `ToRow` (`internal/event`) and the collector's `toClickHouseRow` share fixtures in `internal/event/testdata`, so both paths write identical rows.
- Limits: 1000 messages and 16 MiB per call. `400` malformed body, `401` wrong token, `413` too large.

`GET /healthz` answers `ok`.

## Configuration

| Variable | Meaning |
|---|---|
| `INGESTD_TOKEN` | Shared secret callers send as a Bearer token, at least 32 characters (`openssl rand -hex 32`) |
| `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, `CLICKHOUSE_DATABASE` | Where `events` lives. The user only needs to insert |
| `PORT` | Default 8790 |

## Develop

```sh
cd services/ingestd
go test -race ./...
INGESTD_TOKEN=$(openssl rand -hex 32) CLICKHOUSE_URL=http://localhost:8123 go run ./cmd/ingestd
```

No third-party modules: only the Go standard library.
