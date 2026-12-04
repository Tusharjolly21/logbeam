# LogBeam

Privacy-friendly web and product analytics: see which traffic turns into signups and revenue. Open core, with a hosted cloud at [logbeam.io](https://logbeam.io).

Status: early scaffold. Nothing is deployed yet.

## Layout

| Path | What it is |
|---|---|
| `packages/shared` | Event schema and validation, URL sanitizing, cookieless daily-rotating visitor hash, bot filter, coarse user-agent parsing |
| `packages/script` | Browser tracker: page views including single-page-app navigation, `track()`, `identify()` (product mode), consent, Do Not Track, batching with `sendBeacon` on page hide. `pnpm build` makes `dist/script.js` and fails above 2 KB gzipped |
| `packages/sites` | Sites per workspace: Postgres and memory stores, domain and origin validation, public project keys, install snippet, site limit check |
| `apps/collector` | `POST /v1/events`: validates, checks the site's key and allowed origins (cached lookup), applies plan limits, writes to ClickHouse. Runs on Node (`src/server.ts`) or a Worker. See [apps/collector/README.md](apps/collector/README.md) |
| `apps/web` | Dashboard (Next.js): visitors, pageviews, top pages and referrers for a date range, with sign-up and login on `packages/auth`. See [apps/web/README.md](apps/web/README.md) |

Planned: multiple sites and accounts, more reports, billing (Dodo Payments).

## Develop

```sh
pnpm install
pnpm typecheck
pnpm test
```

## Install on a site

```html
<script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_..."></script>
```

Options: `data-mode="product"` (stable anonymous id and 30-minute sessions in localStorage, enables `identify`), `data-consent="required"` (nothing is sent or stored until consent), `data-endpoint` (first-party proxy), `data-dnt="false"` (ignore Do Not Track). Page views are counted on load and on every `history.pushState`, `replaceState` and back/forward navigation; `#hash` changes are ignored.

```js
logbeam("track", "signup_completed", { plan: "pro" }); // call after the outcome succeeds
logbeam("identify", "user_123");                        // product mode only, your own id, never an email
logbeam("consent", "granted");                          // or "denied" to drop the queue and stored ids
logbeam("reset");                                       // forget ids, for example on sign-out
```

Calls made before the script loads are queued if you add this stub first:
`window.logbeam = window.logbeam || function () { (logbeam.q = logbeam.q || []).push(arguments) };`

## Collector contract

`POST /v1/events` with the public project key in header `x-logbeam-key` or in `?key=` (the browser script uses `?key=` with a `text/plain` body, which needs no CORS preflight and works with `sendBeacon`), and body `{ "schema_version": 1, "events": [...] }`. Responds `202 { accepted, receipt_version }` once rows are queued. The request origin must be in the site's allowed origins. Private mode sites reject `identify` and client-supplied ids. IP addresses are used only as hash input (and passed to the optional `allowRequest` rate-limit hook) and are never stored. The user agent is reduced to device, browser and OS. Referrers are stored as a hostname, blank for internal navigation.

Product spec: [docs/spec/v1.md](docs/spec/v1.md).
