<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logbeam-lockup-white.svg">
    <img src="docs/brand/logbeam-lockup.svg" alt="LogBeam" height="40">
  </picture>
</h1>

Privacy-friendly web and product analytics: see which traffic turns into signups and revenue. Open core, with a hosted cloud at [logbeam.io](https://logbeam.io).

Status: early scaffold. Nothing is deployed yet.

## Layout

| Path | What it is |
|---|---|
| `packages/shared` | Event schema and validation, URL sanitizing, cookieless daily-rotating visitor hash, bot filter, coarse user-agent parsing |
| `packages/script` | Browser tracker, published to npm as `@logbeam/script`: page views including single-page-app navigation, `track()`, `identify()` (product mode), consent, Do Not Track, batching with `sendBeacon` on page hide. `pnpm build` makes `dist/script.js` (fails above 2 KB gzipped) plus ESM and CommonJS builds with types, then checks the packed package. See `packages/script/RELEASING.md` |
| `packages/sites` | Sites per workspace: Postgres and memory stores, domain and origin validation, public project keys, install snippet, site limit check |
| `apps/collector` | `POST /v1/events`: validates, checks the site's key and allowed origins (cached lookup), applies plan limits, then hands the rows on: to a Cloudflare Queue on the Worker, or to an in-memory write buffer on Node. See [apps/collector/README.md](apps/collector/README.md) |
| `services/ingestd` | Go ingestion service: checks queued events and writes them to ClickHouse in large batches, finds and sets aside events ClickHouse refuses, and tells the queue what to retry. See [services/ingestd/README.md](services/ingestd/README.md) |
| `apps/ingestd-worker` | Cloudflare Queue consumer that runs `services/ingestd` on Cloudflare Containers, with retries and a dead-letter queue |
| `services/crawlerd` | Go service for the AI crawler report: `POST /v1/crawlers` stores requests made by known AI crawlers, reported by the site's own server. See [services/crawlerd/README.md](services/crawlerd/README.md) |
| `apps/web` | Dashboard (Next.js): visitors, pageviews, top pages and referrers for a date range, with sign-up and login on `packages/auth`. See [apps/web/README.md](apps/web/README.md) |
| `apps/crawlerd-worker` | Runs `services/crawlerd` on Cloudflare Containers behind a small Worker |
| `apps/cron` | Cloudflare Cron Worker that runs the website's scheduled jobs (retention daily, usage alerts hourly) |
| `packages/migrate` | Database migration runner for `db/postgres` and `db/clickhouse` |

Planned: multiple sites and accounts, more reports, billing (Dodo Payments).

## Develop

```sh
pnpm install
pnpm typecheck
pnpm test
```

## Database changes

Schema changes are numbered SQL files in `db/postgres` and `db/clickhouse`. `pnpm db:migrate` runs, in order, the files a database has not run yet, and records each one (`schema_migrations` in Postgres, `logbeam.schema_migrations` in ClickHouse). Set `DATABASE_URL` (the direct Postgres address, not Hyperdrive or a pooler) and/or `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD` (a user allowed to create tables). `--dry-run` lists what would run. It runs the TypeScript directly, so it needs Node 22.18 or later.

- Never edit a file that has run anywhere: the runner refuses to continue when a recorded file's contents changed. Add a new file instead.
- In Postgres each file runs in one transaction with its record, under a lock, so two runs at once are safe. ClickHouse has neither, so write its files with `IF NOT EXISTS` and run one migration at a time.
- Run migrations before deploying code that needs them, and write them so the code still running keeps working (add columns and tables first, remove old ones in a later release).

## Deploy (LogBeam Cloud)

`.github/workflows/deploy.yml` deploys to Cloudflare after CI passes on `main`, or by hand from the Actions tab: database migrations first, then the website, then the collector, the cron Worker (whose service binding needs the website) and the AI crawler service (built with Docker). It does nothing until the repository variable `DEPLOY_ENABLED` is `true`. It needs the secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `MIGRATE_DATABASE_URL` (direct Postgres address), `CLICKHOUSE_URL`, `CLICKHOUSE_ADMIN_USER` and `CLICKHOUSE_ADMIN_PASSWORD`, and the variable `HYPERDRIVE_ID`, which it writes into both `wrangler.jsonc` files. Deploys run one at a time in the `production` environment; add required reviewers there to approve each one. The Workers' own settings are Worker secrets, set once with `wrangler secret put`.

## Install on a site

Guides for the script tag, React, Next.js, Vue, Nuxt, Svelte, SvelteKit and Astro, and for serving the script from your own domain, are in [docs/install](docs/install/README.md).

```html
<script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_..."></script>
```

Options: `data-mode="product"` (stable anonymous id and 30-minute sessions in localStorage, enables `identify`), `data-consent="required"` (nothing is sent or stored until consent), `data-endpoint` (first-party proxy or your own collector, see [docs/install/self-hosting-the-script.md](docs/install/self-hosting-the-script.md)), `data-dnt="false"` (ignore Do Not Track). Page views are counted on load and on every `history.pushState`, `replaceState` and back/forward navigation; `#hash` changes are ignored.

```js
logbeam("track", "signup_completed", { plan: "pro" }); // call after the outcome succeeds
logbeam("identify", "user_123");                        // product mode only, your own id, never an email
logbeam("consent", "granted");                          // or "denied" to drop the queue and stored ids
logbeam("reset");                                       // forget ids, for example on sign-out
```

Calls made before the script loads are queued if you add this stub first:
`window.logbeam = window.logbeam || function () { (logbeam.q = logbeam.q || []).push(arguments) };`

## Public dashboards

Settings > Public link makes a read-only page at `/share/<token>` with the site's icon, name and a turning globe of its countries, and the LogBeam name at the foot. The owner chooses which cards it shows (only those are queried), can put a password on it (scrypt hash; a wrong guess is limited to 10 per address and 100 per link in 15 minutes; the unlock cookie is scoped to the link and stops working when the password or link changes), and can allow embedding at `/share/<token>/embed?theme=light|dark`. That one path may be framed by other sites; a password turns embedding off. Options live on the share link (Postgres 033).

## Collector contract

`POST /v1/events` with the public project key in header `x-logbeam-key` or in `?key=` (the browser script uses `?key=` with a `text/plain` body, which needs no CORS preflight and works with `sendBeacon`), and body `{ "schema_version": 1, "events": [...] }`. Responds `202 { accepted, receipt_version }` once rows are queued. The request origin must be in the site's allowed origins. Private mode sites reject `identify` and client-supplied ids. IP addresses are used only as hash input (and passed to the optional `allowRequest` rate-limit hook) and are never stored. The user agent is reduced to device, browser and OS. Referrers are stored as a hostname, blank for internal navigation.

### Revenue

`POST /v1/revenue` is for your server, never the browser. Create a secret revenue key in the site's settings (`lb_rev_…`, shown once, stored hashed) and send `Authorization: Bearer <key>` with `{ "events": [{ "type": "purchase" | "refund", "order_id", "amount_cents", "currency", "anonymous_id", "user_id"?, "occurred_at"?, "refund_id"?, "props"? }] }` (1 to 100 events). Amounts are integer cents and the currency is an ISO code. The site must be in Product mode: read the visitor's id in the browser with `logbeam("visitorId")`, send it to your server with the order, and pass it as `anonymous_id`, so the payment is tied to the visits before it. The event id is derived from the site, type, `order_id` and `refund_id`, so sending an order again is counted once (give each refund of one order its own `refund_id`). All of a batch is stored or none of it. Needs `db/postgres/007_revenue_keys.sql`. Responds `202 { accepted }`, `400` with the reason for an invalid batch, `401` for a missing, wrong or removed key (a removed key stops within the site cache time), `503` with `retry-after` when it should be retried.

`POST /v1/server-events` sends custom events from your backend (a renewal, a finished export, an inbound webhook) with the same secret key and Product mode: `Authorization: Bearer lb_rev_…` and `{ "events": [{ "name", "anonymous_id"? , "user_id"?, "event_id"?, "occurred_at"?, "url"?, "props"? }] }` (1 to 100 events). Each event needs `anonymous_id` (from `logbeam("visitorId")`, so it joins that visitor's journey) or `user_id` (then it counts under one id per user). Give your own `event_id` (an invoice or job id) and a retry is stored once; without it every request is new. `occurred_at` may be up to 7 days old. Only the host and path of `url` are kept. Unlike revenue, these count toward the plan and pass the same per-site rate limit as browser events (`429`, `402 plan_limit_reached`). Same responses otherwise.
