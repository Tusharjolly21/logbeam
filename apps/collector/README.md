# @logbeam/collector

Receives events at `POST /v1/events`, purchases at `POST /v1/revenue` and payment provider webhooks at `POST /v1/webhooks/<provider>/<webhook id>` (see the root README). The handler (`src/collect.ts`) is fetch-style, so it can run on a Worker; `src/server.ts` runs it on plain Node.

## Run

```sh
pnpm --filter @logbeam/collector build
DATABASE_URL=postgres://… CLICKHOUSE_URL=http://localhost:8123 LOGBEAM_HASH_SECRET=<32+ random chars> \
  pnpm --filter @logbeam/collector start
```

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | Postgres with `db/postgres/001`–`003`, `007` and `014` applied. Sites, revenue keys and webhook connections are looked up here |
| `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, `CLICKHOUSE_DATABASE` | Where events are inserted (`logbeam.events`) |
| `LOGBEAM_HASH_SECRET` | Secret for the cookieless visitor hash, at least 32 characters |
| `LOGBEAM_BILLING=1` | Enforce plan limits (hosted cloud). Off by default, so self-hosted installs have no caps. Turn it on together with billing in the web app (the `DODO_*` variables) |
| `LOGBEAM_SITE_CACHE_MS` | How long a site is cached (default 60000) |
| `LOGBEAM_TRUST_PROXY=1` | Trust `x-forwarded-for` / `cf-connecting-ip` from a proxy in front. Otherwise the socket address is used |
| `LOGBEAM_SECRETS_KEY` | 32 random bytes in base64 (`openssl rand -base64 32`), the same value as the web app. Opens the payment providers' signing secrets. Without it `/v1/webhooks` answers 404; a malformed value stops startup |
| `PORT` | Default 8787. `GET /healthz` answers `ok` |

## Site lookup

The project key in each request is resolved through a cache (`createSiteLookup` in `packages/sites`), so events cost no database query:

- A site is cached for 60 seconds. New sites work at once; a deleted site, or changed allowed origins or mode, takes effect within that time.
- Unknown keys are cached for 30 seconds, and malformed keys never reach the database.
- If Postgres is down, cached sites keep working; an uncached key gets `503` with `retry-after` so the browser retries.

Revenue keys go through the same kind of cache (`revenueKeyLookupSource`). Revenue is never held back by plan limits, so a paid order is always recorded.

## Payment provider webhooks

`POST /v1/webhooks/dodo/<lb_wh_…>` takes Dodo Payments deliveries for the site that owns the id (created in site settings, `db/postgres/014_revenue_webhooks.sql`). Each delivery must carry a valid Standard Webhooks signature made with the endpoint's signing secret and a timestamp within 5 minutes; the secret is stored sealed (AES-256-GCM, `packages/sites/src/secret-box.ts`) and opened per delivery, without a cache, so disconnecting stops deliveries at once.

`payment.succeeded` becomes a purchase (order id = Dodo payment id, amount = `total_amount` in the smallest currency unit, customer = Dodo customer id) and `refund.succeeded` a refund of that payment. The visitor comes from `metadata.logbeam_visitor_id`, which the site sets on the checkout. Rows are built exactly like `/v1/revenue` (`revenueRow`), so a redelivery gets the same event id and counts once. Other event types, card-update charges and payments older than the 90-day backfill window answer `200` with `ignored`, so Dodo stops resending them; a bad signature answers `401`, a site outside Product mode `409`, and storage problems `503` so Dodo retries. Add a provider by writing a mapper next to `src/providers/dodo.ts` and listing it in `src/webhooks.ts`.

Plan limits use billing's quota gate, cached per workspace for a minute; it fails open if billing lookups error.
