# @logbeam/collector

Receives events at `POST /v1/events`, purchases at `POST /v1/revenue`, backend custom events at `POST /v1/server-events` and payment provider webhooks at `POST /v1/webhooks/<provider>/<webhook id>` (see the root README). The handler (`src/collect.ts`) is fetch-style, so it can run on a Worker; `src/server.ts` runs it on plain Node.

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
| `INGESTD_URL`, `INGESTD_TOKEN` | Optional. Write through the Go ingestion service ([`services/ingestd`](../../services/ingestd/README.md)) instead of straight into ClickHouse, with the token ingestd was started with (32+ characters) |
| `PORT` | Default 8787. `GET /healthz` answers `ok` |

### Write buffer (Node)

The Node server does not write each request to ClickHouse. Accepted rows go into an in-memory buffer (`src/write-buffer.ts`) and the request is answered at once. The buffer writes every 2 seconds or every 5000 rows. While ClickHouse (or ingestd) is unreachable it keeps the rows and retries after 1, 2, 4… up to 60 seconds; past 200,000 waiting rows new requests get `503` so browsers and servers back off. If ClickHouse refuses a batch because of a bad value, the batch is halved until the bad rows are found; only those are logged and dropped. On `SIGTERM` the server stops taking requests and writes out what is held. Held rows live only in memory, so a crash loses what was waiting (at most a few seconds' worth when ClickHouse is healthy).

## Cloudflare

The hosted cloud runs the collector as a Cloudflare Worker: `src/worker.ts`, `wrangler.jsonc`. `pnpm cf:dev` runs it locally against `.dev.vars` and the Hyperdrive `localConnectionString`. `pnpm cf:deploy` ships it. The Node server above stays for self-hosting.

- **Settings:** the same names as the table above, set as Worker secrets (`wrangler secret put NAME`). They are read once per isolate, so a missing one answers `500` and logs the reason. `PORT` and `LOGBEAM_TRUST_PROXY` do not apply: Cloudflare always sets `cf-connecting-ip`, and clients cannot forge it.
- **Postgres** goes through Hyperdrive (binding `HYPERDRIVE`, the same config as the website, with query caching disabled so a deleted site, revoked key or disconnected webhook stops at once). Each request opens its own small pool and closes it after the response (`ctx.waitUntil`), because a Worker may not reuse another request's connection. Site and key lookups stay cached across requests in the isolate.
- **Events queue:** accepted rows go on the Cloudflare Queue `logbeam-events` (binding `EVENTS_QUEUE`, `src/queue.ts`), packed into messages under Cloudflare's 128 KB cap, and the request is answered `202` once the queue has them. If the queue refuses, the answer is `503` with `retry-after`. [`apps/ingestd-worker`](../ingestd-worker/README.md) drains the queue into ClickHouse through the Go ingestion service, with retries and a dead-letter queue, so a slow, sleeping or down ClickHouse no longer loses visits. Without the binding, rows go straight to ClickHouse.
- **Rate limit:** `POST /v1/events` is capped per site and visitor address by the `EVENTS_LIMITER` rate limiting binding (600 a minute in each Cloudflare location), answering `429` past it. The address is only a counter key inside Cloudflare. If the limiter fails, requests go through.

## Traffic filter

Before anything is stored, `src/shield/shield.ts` drops traffic that is not a person, with a quiet `202` so the sender does not retry:

- **Bots by user agent** (`isBot` in `packages/shared`): crawlers, headless and automated browsers (Selenium, Puppeteer, Playwright, PhantomJS), link previews, uptime and speed checkers, and HTTP libraries.
- **Data-center networks**: the network number (ASN) Cloudflare attaches to each request (`request.cf.asn`) is checked against about 950 hosting and data-center networks (`src/shield/datacenter-asns.ts`, from X4BNet's MIT-licensed list). Real people rarely browse from a data center; scrapers and fake-traffic tools nearly always do. Privacy relays are kept: iCloud Private Relay (Akamai, Fastly) and Cloudflare WARP are never treated as data centers. The visitor's address is not read for this. The Node server has no network number, so this check only runs on the Worker.
- **Referrer spam**: events whose referrer is one of about 2,350 known spam domains or their subdomains (`src/shield/referrer-spam.ts`, Matomo's public-domain list) are skipped; the rest of the request is kept.

Refresh both lists with `pnpm --filter @logbeam/collector shield:update` and review the diff before committing: a wrong entry drops real visits.

## Site exclusion rules

Each site can also drop traffic its owner does not want counted (`packages/sites/src/exclusions.ts`, table `db/postgres/029_site_exclusions.sql`), up to 100 rules:

- `ip`: one address or a CIDR range, IPv4 or IPv6 (`203.0.113.7`, `2001:db8::/48`), for the owner's own visits. The address is compared in memory and never stored; IPv4-mapped IPv6 counts as IPv4.
- `country`: a two-letter code.
- `path`: a page pattern, `*` for one segment and `**` for any number (`/admin/**` also matches `/admin`).
- `hostname`: an exact host, or `*.example.com` for every subdomain (staging and preview deploys).

Address and country rules are checked once per request, before the rate and plan limits, and answer the same quiet `202` as the traffic filter, so excluded visits cost no quota. Path and hostname rules skip single events. The rules load with the site and share its cache, so a new rule applies within 60 seconds; past data is not changed. Rules are managed with `GET`/`POST /api/v1/exclusions` in the web app.

## Site lookup

The project key in each request is resolved through a cache (`createSiteLookup` in `packages/sites`), so events cost no database query:

- A site is cached for 60 seconds. New sites work at once; a deleted site, or changed allowed origins or mode, takes effect within that time.
- Unknown keys are cached for 30 seconds, and malformed keys never reach the database.
- If Postgres is down, cached sites keep working; an uncached key gets `503` with `retry-after` so the browser retries.
- On Cloudflare a second copy sits in the `SITE_SETTINGS` KV namespace, shared by every instance (`packages/sites/src/shared-settings.ts`). The website writes it whenever a site or its exclusion rules change, so the collector reads Postgres only for a site it has no copy of, or when the copy is 12 hours old. Visits are counted while the database is down, and they do not keep a database that bills by the minute awake. A change reaches every location within two minutes. The deploy creates the namespace.

Revenue keys go through the same kind of cache (`revenueKeyLookupSource`). Revenue is never held back by plan limits, so a paid order is always recorded. Server events (`src/server-events.ts`) use the same key and checks (`src/server-key.ts`) but do count toward the plan and the rate limit, like browser events.

## Payment provider webhooks

`POST /v1/webhooks/<dodo|stripe|polar>/<lb_wh_…>` takes payment provider deliveries for the site that owns the id (created in site settings, `db/postgres/014_revenue_webhooks.sql` to `016_polar_webhooks.sql`). Each delivery must carry a valid signature made with the endpoint's signing secret and a timestamp within 5 minutes: Standard Webhooks headers for Dodo and Polar (older Polar secrets are keyed with their UTF-8 bytes; both keys are tried), `Stripe-Signature` for Stripe. The secret is stored sealed (AES-256-GCM, `packages/sites/src/secret-box.ts`) and opened per delivery, without a cache, so disconnecting stops deliveries at once.

The visitor comes from `logbeam_visitor_id` in metadata, which the site sets on the checkout. Rows are built exactly like `/v1/revenue` (`revenueRow`), so a redelivery gets the same event id and counts once. Event types LogBeam does not use, and payments older than the 90-day backfill window, answer `200` with `ignored`, so the provider stops resending them; a bad signature answers `401`, a site outside Product mode `409`, and storage problems `503` so the provider retries.

| Provider | Purchases | Refunds |
| --- | --- | --- |
| Dodo (`src/providers/dodo.ts`) | `payment.succeeded`: order id = payment id, amount = `total_amount`, customer = Dodo customer id. Card-update charges are skipped. | `refund.succeeded` |
| Stripe (`src/providers/stripe.ts`) | One-off: `checkout.session.completed` once paid, or `checkout.session.async_payment_succeeded`; order id = payment intent, so both count once. Subscriptions: `invoice.paid` (first payment and renewals), order id = invoice, visitor from the subscription's metadata (`subscription_data.metadata` at checkout); Checkout in subscription mode is skipped. A Payment Link's `client_reference_id` is used as the visitor when it is a LogBeam id. | `refund.created` / `refund.updated` (and `charge.refund.updated` before API version 2024-10-28) once `succeeded`, keyed by refund id |
| Polar (`src/providers/polar.ts`) | `order.paid` (one-off sales, first subscription payment and renewals): order id = Polar order id, amount = `total_amount`. The visitor comes from the order's metadata, or for renewals the subscription's (Polar copies checkout metadata onto both). Free orders are skipped. | `refund.created` / `refund.updated` once `succeeded` |

Stripe sends payloads in the endpoint's API version, so the Stripe mapper reads only fields that are stable across versions. Add a provider by writing a `WebhookProvider` (signature check and mapper) in `src/providers/` and listing it in `src/webhooks.ts`.

Plan limits use billing's quota gate, cached per workspace for a minute; it fails open if billing lookups error. The month's event count is not counted here: the website saves it in Postgres (`workspace_usage`, `db/postgres/018_workspace_usage.sql`) every hour and on dashboard loads, and the collector compares that saved count with the plan's hard cap. So the collector needs no ClickHouse read access, and a workspace can pass its cap by up to an hour of traffic before it is stopped, well inside the 20% margin. An upgrade takes effect within a minute, because the plan is read fresh.
