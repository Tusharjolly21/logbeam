# LogBeam

Privacy-friendly web and product analytics: see which traffic turns into signups and revenue. Open core, with a hosted cloud at [logbeam.io](https://logbeam.io).

Status: early scaffold. Nothing is deployed yet.

## Layout

| Path | What it is |
|---|---|
| `packages/shared` | Event schema and validation, URL sanitizing, cookieless daily-rotating visitor hash, bot filter |
| `packages/script` | Browser tracker: page views, `track()`, consent, Do Not Track, batching |
| `apps/collector` | `POST /v1/events` handler (runs on a Cloudflare Worker or plain Node), validates, checks origin, queues rows |
| `apps/web` | Dashboard (Next.js): visitors, pageviews, top pages and referrers for a date range, behind a login. See [apps/web/README.md](apps/web/README.md) |

Planned: multiple sites and accounts, more reports, billing (Dodo Payments).

## Develop

```sh
pnpm install
pnpm typecheck
pnpm test
```

## Collector contract

`POST /v1/events` with header `x-logbeam-key: <public project key>` and body `{ "schema_version": 1, "events": [...] }`. Responds `202 { accepted, receipt_version }` once rows are queued. The request origin must be in the site's allowed origins. Private mode sites reject `identify` and client-supplied ids. IP addresses are used only as hash input and are never stored.

Product and architecture notes live in the project spec (not yet in this repo).
