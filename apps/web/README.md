# @logbeam/web

The LogBeam dashboard (Next.js App Router, Tailwind): accounts, sites per workspace with an install snippet, and per-site unique visitors and pageviews over a date range, with breakdowns by page, source, UTM tags, device, browser, OS and country, a custom events report, goals with conversion rates, and funnels.

## Run it on sample data

```sh
cp .env.example .env.local
# Quickest: leave DATABASE_URL and CLICKHOUSE_URL empty, set LOGBEAM_DEMO_DATA=1 and LOGBEAM_ALLOW_SIGNUP=1
pnpm dev
```

Open http://localhost:3000/signup, create an account and add a site. With `LOGBEAM_DEMO_DATA=1` and no `CLICKHOUSE_URL`, the dashboard runs on 90 days of generated data and shows a "Sample data" badge. Without `DATABASE_URL`, accounts are kept in memory and vanish on restart.

## Run it on real events

Set `CLICKHOUSE_URL` (plus user, password, database) to read the events the collector writes into `logbeam.events` (schema in `db/clickhouse/001_events.sql`). Dashboard queries only read; they set `readonly=1`. The one exception is deleting events (data retention and deleted sites, below), so the ClickHouse user needs the `ALTER DELETE` grant on `logbeam.events`.

## Cloudflare

The hosted cloud runs this app on Cloudflare Workers through [OpenNext](https://opennext.js.org/cloudflare) (`open-next.config.ts`, `wrangler.jsonc`). `next dev`, `next start` and tests stay on plain Node.

- `pnpm cf:build` builds the Worker into `.open-next/`. `pnpm cf:preview` also runs it in Cloudflare's local runtime, against the `localConnectionString` Postgres and `.dev.vars` settings. `pnpm cf:deploy` builds and deploys it.
- **The public demo is gated** (`worker/index.ts`, `lib/demo/demo-gate.ts`): its filter links are endless, and scrapers that ignore robots.txt once asked for 230,000 of them a day at about a second of CPU each. Plain demo pages come from Cloudflare's cache for 5 minutes and set an `lb_demo` cookie; filtered pages, detail pages and `/api/sites/demo/*` need that cookie, and without it are answered before Next.js loads. Only on Cloudflare: `next start` has no gate.
- **Postgres** is reached through Hyperdrive, bound as `HYPERDRIVE`. A Worker may not reuse a connection opened by another request, so `lib/db.ts` gives each request its own small pool: Hyperdrive keeps the real connections warm. On Node the process shares one pool. Keep `DATABASE_URL` set as well, because it switches the app to Postgres. Create the Hyperdrive config with `--caching-disabled`: its query cache serves reads up to 75 seconds old and ignores writes, so a sign-out, password reset, revoked key or plan change would not take effect at once.
- **ClickHouse** is reached with `@clickhouse/client-web`, which uses `fetch`, through one factory in `lib/clickhouse-client.ts`.
- **Settings** are Worker secrets (`wrangler secret put NAME`), the same names as in the tables of this README.
- Needs the Workers Paid plan: a password check takes more than the free plan's 10 ms of CPU.
- **Sign-in limits** are kept in Postgres (`db/postgres/017_auth_rate_limits.sql`), because each Worker isolate would otherwise count on its own: 5 wrong passwords per address and email in 15 minutes, 5 sign-ups per address an hour, 3 reset or verification emails per account an hour. Keys are stored as hashes.
- **Security headers** on every response (`lib/security-headers.ts`): HTTPS only for two years (HSTS, not preloaded), no framing by other sites, no MIME sniffing, a strict referrer policy. A full Content-Security-Policy is still to do; it needs per-request nonces for Next.js's inline scripts.
- **Bot check on sign-up:** set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` (a Cloudflare Turnstile widget) and the sign-up form shows the check; the server verifies each pass with Cloudflare and refuses the sign-up if it cannot (`lib/turnstile.ts`). Leave both unset to turn it off. One without the other is an error.

## Sites

Each workspace has its own sites (`packages/sites`, table in `db/postgres/002_sites.sql`). Adding a site gives it a public project key (`lb_live_…`), default allowed origins (the domain and its www), and an install snippet on its settings page. URLs are per site: `/dashboard/<siteId>` (overview) and `/dashboard/<siteId>/settings`; `/dashboard` is the All websites page (see below). New sections go in `components/site-tabs.tsx`.

The site limit is a placeholder (`LOGBEAM_MAX_SITES`, default 5) until billing supplies plan entitlements; `siteLimit()` in `lib/sites-core.ts` is the one place to swap. The collector can look sites up with `createSiteService(store).forCollector(key)`, which returns the shape its `getSite` dependency expects.

Deleting a site deletes its Postgres rows (goals, funnels, notes, keys, share link, exclusion rules cascade) and then its events in ClickHouse. If the event delete fails, the site is still gone and the next retention run removes its events.

## All websites

`/dashboard` shows every site of the workspace on one screen once there are two or more (with one site it goes straight to it, with none to Add a site). Each card has the site's visitors, the change against the previous period and a visitor trend; the totals at the top add every site up. Search, sort (visitors, pageviews, change, name) and the grid or list layout are in the URL (`?q=`, `?sort=`, `?view=list`), and opening a site keeps the chosen range. Each site is counted over the picked range in its own time zone, so its card matches its own dashboard. Sites are queried four at a time (`lib/all-sites/load.ts`); a site whose query fails shows "could not be loaded" and is left out of the totals. The site switcher links here.

## Command palette (Cmd+K)

Cmd+K (Ctrl+K on Windows and Linux), or the Search button in the header, opens a palette on every signed-in page: the current site's sections and Import data, All websites and every site, the workspace pages (Account, Members, Email reports, Billing, AI access), Add a site (not for viewers) and the light/dark switch. Typing ranks by label, then by keywords ("team" finds Members, "claude" finds AI access), then letters in order; every word has to match. Items and ranking are in `lib/command-palette/items.ts`; the dialog (`components/command-palette.tsx`) renders in a portal on `document.body`, because the header's backdrop blur would otherwise trap a fixed overlay inside it.

## Data retention

`GET` or `POST /api/cron/retention` with `Authorization: Bearer $CRON_SECRET` runs one retention pass (`lib/retention`). Schedule it once a day: Vercel Cron sends exactly that request when `CRON_SECRET` is set; any other scheduler can `curl -X POST`. Without `CRON_SECRET` the route answers 404. A pass:

- Deletes each site's events older than its workspace's retention: the start of the UTC day that many calendar months ago. On LogBeam Cloud this is the plan's retention (12, 24 or 48 months). When access lapses (trial ended, payment on hold, expired), the last plan's retention still applies, so nothing is wiped the day a trial ends. Self-hosted builds keep everything unless `LOGBEAM_RETENTION_MONTHS` is set.
- Deletes events of sites that no longer exist. It refuses when Postgres lists no sites at all while ClickHouse holds events, which points to a wrong `DATABASE_URL` rather than a real wipe.
- Skips the run while an earlier delete is still being applied, and counts before deleting, so a quiet day queues no work. Deletes are ClickHouse mutations (`ALTER TABLE events DELETE`), applied in the background.

It answers with a JSON report (cutoff, sites and matched rows per retention, orphaned sites, workspaces whose plan lookup failed) and logs the same line. `lib/retention/clickhouse.integration.test.ts` runs the real SQL when `CLICKHOUSE_PARITY_URL` is set, in its own database.

## How numbers are counted

All query rules live in `lib/stats/clickhouse.ts`, mirrored by `lib/stats/memory.ts` (tests and demo mode).

- **Pageviews**: distinct `event_id` of `type = 'pageview'`, so a retried batch is not double counted. No `FINAL`.
- **Unique visitors**: distinct `visitor_id` per day in the site's time zone, summed over the range. Private-mode visitor ids rotate daily (at the site's midnight), so one person on two days counts twice.
- **Breakdowns** (`lib/stats/dimensions.ts`): pages, device, browser, OS and country group each pageview by its own value. Referrers and UTM source, medium and campaign use the value on each visitor's first pageview of the day (their entry source), because those only appear on the landing URL. Internal navigation and self-referrals count as "Direct / none".
- **Custom events**: `type = 'event'` rows grouped by `name`, counted as distinct `event_id` and daily-unique visitors. Clicking an event breaks it down by one top-level property; string values are shown as-is, other JSON values as JSON text (`42`, `true`), and events without the property as "(not set)".
- **Goals** (`/dashboard/<siteId>/goals`): a page pattern (`/pricing`, `/blog/*` for one segment, `/docs/**` for any depth) or a custom event name. Visitors = daily-unique visitors with a matching page view or event; conversions = distinct matching events; rate = converting visitors / all visitors in the range. All goals of a site are computed in one ClickHouse scan. Definitions live in Postgres (`db/postgres/004_goals.sql`), or in memory in demo mode, where each site starts with a few sample goals.
- **Funnels** (`/dashboard/<siteId>/funnels`): 2 to 8 steps picked from goals (copied when saved, so deleting a goal later does not break a funnel). A visitor reaches step N when they completed steps 1..N in order, with anything in between, and each later step came within the funnel's time to finish of the step 1 it continues. "Same day" (the default) keeps the per visitor-day rule, since Private mode ids rotate daily; 2 to 30 days follow one visitor across days and only help Product mode sites (`db/postgres/026_funnel_window.sql`). The card also shows the average time from step 1 to the last step among visitors who finished (their first finish). One automaton in `lib/stats/funnel.ts` (memory) and an `arrayFold` in ClickHouse; `lib/stats/parity.integration.test.ts` checks both agree on several windows, with same-millisecond ties broken by event id. Definitions in Postgres (`db/postgres/006_funnels.sql`) or memory in demo mode. MCP: `get_funnels` returns `window_days` and `average_seconds_to_complete`; `create_funnel` takes `window_days`.
- **Change vs previous period**: compares with the period just before, up to the same point in time, so "today so far" is compared with "yesterday up to now".
- Days and hours are the site's own (see "Site time zone" below).

## Realtime

`/dashboard/<siteId>/realtime` shows who is on the site now and a live feed. The page renders a first snapshot on the server, then polls `GET /api/sites/<siteId>/realtime` every 5 seconds while the tab is visible (backing off to 60 seconds on errors, pausing when hidden). The endpoint needs a session and returns 404 for sites outside the user's workspace.

Rules live in `lib/realtime/clickhouse.ts`, mirrored by `lib/realtime/memory.ts`:

- **Active visitors**: distinct `visitor_id` with a `pageview` or custom `event` in the last 5 minutes (`identify` does not count).
- **Active pages**: each active visitor counted once, on the path of their latest page view.
- **Per-minute strip**: visitors and pageviews per minute for the last 30 minutes.
- **Live feed**: the 50 newest page views and events from the last 30 minutes, newest first, one row per `event_id`. Visitors show as the first 8 characters of their hashed id; self-referrals show no source.

In demo mode the feed is generated per minute from a fixed seed, so visitors keep their pages between polls and new ones keep arriving.

## Install check and On hold

A site is **On hold** until LogBeam has received its first page view or custom event (`identify` does not count), and **live** after that. The header shows an On hold chip linking to the install section of site settings, where a live check under the snippet polls `GET /api/sites/<siteId>/install-status` every 3 seconds while waiting (backing off to 60 seconds on errors, pausing when hidden), then once a minute to keep "last event" fresh. When the first event lands, the page refreshes so the chip goes away.

The check reads the newest event of the site (`ORDER BY ts DESC LIMIT 1` inside one `site_id`, so ClickHouse reads in key order), in `lib/install-status/clickhouse.ts`, mirrored by `lib/install-status/memory.ts`. If storage cannot be reached, pages render without the chip and the check keeps retrying.

## Accounts

Login uses `@logbeam/auth` (`packages/auth`) with its Postgres store: set `DATABASE_URL` and apply `db/postgres/001_auth.sql`. Each sign-up gets its own workspace as owner. Sessions are opaque 30-day tokens in the `lb_session` cookie (httpOnly, sameSite lax, secure in production); only their hash is stored, and logging out deletes the session row. Sign-in attempts are limited per client and email (5 per 15 minutes) and per email from anywhere (30 per hour), counted in Postgres (`db/postgres/017_auth_rate_limits.sql`, `038_auth_rate_limit_take.sql`) so the limits hold across server processes. Each attempt is counted before the password is checked, in one locked step, so a burst of simultaneous guesses gets no more than the limit; a right password clears the count.

The client's address (for these limits, IP exclusions and own-visit detection) is only read from a header something trusted wrote. On Cloudflare Workers that is `cf-connecting-ip`, with nothing to set. On a self-hosted server set `LOGBEAM_TRUST_PROXY`: `cloudflare` when it is only reachable through Cloudflare, or `1` behind nginx, Caddy or a load balancer that appends to `X-Forwarded-For` (the last entry is used). Without it no address header is believed, since any client could send one: per-client limits then fall back to per-account ones, and IP exclusions can't match the viewer. IPv6 clients are limited by their /64 network.

`/signup` only exists when `LOGBEAM_ALLOW_SIGNUP=1`. Pages call `requireUser()` and `getCurrentWorkspace()` from `lib/auth.ts`.

### Admin area

`/admin` is the operator's view of the whole install: an overview (what needs a look, the sign-up funnel), every account (plan, sites, this month's events, sign-ups per day, CSV), revenue at list prices, usage (events per day, busiest sites, plan use, sites with no events; read from ClickHouse with `lib/admin/traffic.ts`), system health (sites that stopped counting or turn visits away, what the collector refused, the newest trace of each background job) and the waitlist. It is read-only. Only people whose sign-in email is in `LOGBEAM_ADMIN_EMAILS` (comma separated) and who have confirmed that address get in; everyone else, signed in or not, gets a plain 404, and the Admin link in the sidebar only shows for them. Every page and download under `app/admin` checks this itself (`requireAdmin()` / `adminOrNull()` in `lib/admin/server.ts`; a test fails when one does not). Reads are in `lib/admin/postgres-reader.ts`.

### Quota emails (Cloud)

Every member can turn on a weekly and a monthly email report per website under Settings, Notifications (`/settings/notifications`, code in `lib/reports`, tables in `db/postgres/021_email_reports.sql`). Weekly reports cover Monday to Sunday and monthly ones the calendar month, in the website's own days like the dashboard; each goes out at 8 AM in its time zone on the morning the period closes, at most once per person and period (a ledger), and not at all when the site had no page views. Schedule `POST /api/cron/email-reports` hourly with `Authorization: Bearer $CRON_SECRET` (the `logbeam-cron` Worker does). Every report has an unsubscribe link (`/unsubscribe`, a page with a button) and, on https installs, one-click List-Unsubscribe headers that post to `/api/unsubscribe`.

When billing is on, owners and admins get an email at 80% and at 100% of the monthly event limit, each at most once per month (`lib/usage-alerts.ts`, ledger in `db/postgres/012_usage_alerts.sql`). Each dashboard load checks its workspace after the response; schedule `GET /api/cron/usage-alerts` hourly with `Authorization: Bearer $CRON_SECRET` to cover workspaces nobody is looking at. Every usage count is also saved in `workspace_usage` (`db/postgres/018_workspace_usage.sql`), which is what the collector checks against the plan's hard cap, so that hourly job also keeps the limit enforced.

### Password reset and email verification

Apply `db/postgres/011_email_auth.sql`. Emails go through `@logbeam/mailer` (`lib/mail.ts`): Resend with `RESEND_API_KEY`, SMTP with `SMTP_URL`, otherwise printed to the server log. Links point at `LOGBEAM_APP_URL` (required in production; `http://localhost:3000` in development).

- **Reset** (`/forgot-password`, `/reset-password`): the request page answers the same way whether or not the account exists, and sends after the response so timing does not tell either. Links are single use, expire after 1 hour, and are checked only on submit, so a mail scanner opening the page does not use them up. A reset signs out every session, voids the user's other reset links, marks the email verified and signs in afresh. At most 3 reset emails per address per hour.
- **Verification** (`/verify-email`): a link is sent after sign-up; it expires after 24 hours. Unverified users see a banner with "Resend link" (3 per hour) on site pages, but nothing is blocked. The banner is hidden on production instances without a mail provider.

Tokens are 32 random bytes; only their SHA-256 hash is stored (`auth_tokens`).

Not yet: Google sign-in, magic links, invitations.

## Changing or cancelling a plan

On `/billing`, owners and admins of a paying workspace switch plans in place (`changePlan` in `app/billing/actions.ts`): an upgrade starts at once and the payment provider (Polar, or Dodo) charges the prorated difference; a downgrade waits for the renewal and costs nothing now. Picking the current plan again, or "Keep current plan", drops a waiting downgrade. "Cancel plan" asks once more, then cancels at the end of the paid period; "Resume plan" takes that back. "Payment method and invoices" opens the provider's customer portal. The page never shows a change as done before the provider's webhook confirms it, so a declined card cannot leave a plan nobody paid for. Workspaces without a running subscription still buy through checkout.

## Overview metrics

- **Sessions** are derived, not stored: one visitor on one day in the site's time zone, split at gaps over 30 minutes (`lib/stats/sessions.ts`, mirrored in `sessions-sql.ts`). **Bounce rate** = sessions with one page view and no custom event / all sessions. **Visit duration** = median first-to-last event time over sessions with at least two events.
- **Pages tabs**: Entry and Exit use each visitor-day's first and last page view; Hostnames groups page views by host.
- **AI referrals** keeps entry referrers that are an AI assistant host or subdomain (`lib/stats/ai-sources.ts`).
- **Active times** averages daily-unique visitors per weekday and hour over the last 28 local days, in the site's time zone.
- The **online** pill polls `/api/sites/<id>/realtime?count=1` every 30 seconds while the tab is visible.

### Checking ClickHouse SQL against a real server

`lib/stats/parity.integration.test.ts` runs `ClickHouseStats` and `MemoryStats` on the same demo events and requires equal results. It drops and recreates `logbeam.events`, so point it at a throwaway server only:

```
CLICKHOUSE_PARITY_URL=http://localhost:8123 pnpm --filter @logbeam/web test
```

It is skipped when the variable is not set.

## Visitors and journeys

- **Visitors** (`/dashboard/<siteId>/visitors`): visitor ids active in the range, most recently active first, with entry referrer and page, client and country. "Load more" grows `?limit=` by 50 up to 500. When the site has goals, a picker narrows the list to the visitors who completed one in the range (`?goal=<goalId>`); their rows still count all of their activity. Each goal's name on the Goals tab opens that list. A second picker sorts it (`?sort=`): recently active (default), newest, most page views or most events; ties fall to last activity, then id, so paging stays stable (`lib/stats/visitor-sort.ts`).
- **Journey** (`/dashboard/<siteId>/visitors/<visitorId>`): the visitor's page views and custom events over the 30 days up to now (or `?until=<ISO time>`), grouped into visits (30 minute gap) with time on page, and custom event properties on expand. If the site has goals, the journey ends at the first goal the visitor completed, which is shown as the conversion with "came from", "landed on", "converted on", client and country, first seen and time to convert. Pure logic: `lib/journeys/build.ts`.
- In Private mode ids rotate daily, so a journey is one day. Product mode keeps ids across days, so the 30 day lookback and "first seen" are real there.

## Warehouse export

Each finished UTC day of a site's events can be written to the customer's own bucket, for BigQuery, Snowflake, Athena, DuckDB or their own scripts (`lib/warehouse`). ClickHouse writes the files itself with its `s3()` table function, so no event passes through LogBeam's servers.

- **Where**: Cloudflare R2 (account id), Amazon S3 (region) or Google Cloud Storage (HMAC keys), a bucket and an optional folder. Only those three addresses can be built: ClickHouse makes the request, so a free-form URL would let anyone point it at any server. Every part is checked against a strict character set before it goes into the SQL.
- **Files**: `<prefix>/site=<site id>/date=<YYYY-MM-DD>/events.parquet` (or `events.jsonl.gz`), the Hive layout warehouses read as partitions. Every stored column except the site and import ids, oldest first, retried events once. Writing a day again replaces its file.
- **When**: hourly (`/api/cron/warehouse-export`), each finished day once, oldest first, at most a week back for a new or stalled export and 50 files per run. A failure stops that export for the run and saves its reason (keys removed); the next hour starts again from the same day.
- **API**: `GET /api/v1/exports?site_id=` (tokens that can read) and `POST /api/v1/exports` (tokens that can make changes) with `provider`, `account_id` or `region`, `bucket`, `prefix`, `format` (`parquet` default or `jsonl`), `access_key_id`, `secret_access_key`. Setting up first writes `<prefix>/_logbeam/check.jsonl` with the keys and answers 400 with the bucket's reason if that fails. New keys for the same place keep the progress; a new place starts from yesterday. The secret is sealed with `LOGBEAM_SECRETS_KEY` and never shown. Tokens cannot remove an export.
- **Setup**: Postgres `031_warehouse_exports.sql`; the website's ClickHouse user needs the `S3` grant and a profile that lets it turn read-only off for these writes.

## People

In Product mode, `identify(userId, traits?)` links the browser's anonymous id to the site's own user id. Every anonymous id ever linked to a user id is one of that **person's** devices, so their visits before sign-in and on their other devices read as one person. Server events sent with only a `user_id` are stored under the anonymous id `user:<id>` and link the same way.

- **Rules** (`lib/persons/types.ts`): the first user id an anonymous id is identified as keeps it, so a shared computer that later signs in as someone else does not move the first person's history. Purchases and refunds never link anyone (`008_persons_without_payments.sql`): a payment webhook's `user_id` is the provider's customer id (Dodo `cus_…`), and a guest who pays and then signs in must stay their own account. `traits` overwrite the keys they send and keep the others. Never send emails or names.
- **Storage** (`db/clickhouse/005_persons.sql`): ClickHouse fills `person_aliases` (anonymous id to person) and `person_properties` (one row per trait) from `events` with materialized views as visits are written; the migration also fills them from events already stored. The views run as their creator (`SQL SECURITY DEFINER`, `006_persons_definer.sql`), so the ingestion and import logins need only `INSERT` on `events`. Reads aggregate (`argMinMerge`, `argMax`), never `FINAL`. A bloom filter index on `events.visitor_id` keeps one person's events from reading the whole site.
- **API** (tokens that can read, 600 requests an hour): `GET /api/v1/persons?search=&limit=&offset=` lists people most recently active first (search matches the user id or any current trait value); `?visitor_id=` answers the person an anonymous id belongs to. `GET /api/v1/persons/<userId>?events_limit=&events_offset=` answers traits, devices, activity (page views, custom events, first and last event, signed in or not) and their events from every device, newest first.
- **Retention**: a device link goes once its last signed-in event is older than the plan's retention period, a trait once the identify that last set it is, and both go with a deleted site. Call `identify` at sign-in so traits stay fresh. Undoing an import leaves the links it made.
- Dashboard counts still count anonymous ids (devices), not people.

## Privacy requests (export or delete one person)

For a data access or deletion request, owners and admins can hand over or delete everything stored about one subject on a site (`lib/privacy`). A **user** subject is your own user id: every anonymous id `identify` linked to it, its `user:<id>` server events, any event carrying that user id, and its traits. A **visitor** subject is one anonymous id (`logbeam("visitorId")` in the browser): that device's events and its link only.

- **Export**: `GET /api/sites/<siteId>/privacy/export?kind=user|visitor&id=…` answers a JSON file: the anonymous ids included, traits, and every stored event (all columns but the site id, oldest first, retries once, at most 100,000 with `truncated` past that).
- **Delete**: the `deleteSubjectData` server action (`app/dashboard/[siteId]/settings/privacy-actions.ts`) takes the id twice to confirm and starts `ALTER TABLE ... DELETE` on `events`, `person_aliases` and `person_properties`; rows go within minutes. It answers what matched (events, device links, traits). An empty user id never matches. Access tokens can never delete.
- Viewers can do neither. New visits from the same browser are stored again as usual; call `logbeam("reset")` on that device to start a new anonymous id.

## Things to know

At the top of the overview, "3 things to know this week" names the few facts worth hearing first, each a link to its evidence: "/pricing lost 40% of its Google visitors" (page report), "New country: Brazil" (overview filtered by it), "Reddit sent 3 buyers" (that source's revenue attribution), "Broken page /old-docs got 12 visits" (Problems). The title follows the date range ("today", "this month"); it is hidden while filtering, since it is about the whole site.

How it picks (`lib/highlights/highlights.ts`, pure and tested; no AI model): a source, page or country is a change when it moved at least 25% and by at least 10 visitors (or 2% of the site's visitors), and moved unlike the rest of the site (the same excess as "Why did it change?"). New values need 3 visitors (or 0.5%). For the two sources that moved most, a second read of their entry pages names the page carrying the change. Facts of the period alone: the source with the most buyers (a buyer weighs the site's visitors per buyer), the most visited broken page and the spot with the most rage clicks (3 or more). The strongest three win, at most two of a kind, never two about the same source or page. Changes, "new" and "none the week before" are only said when LogBeam counted the whole period before (`isComparable`, from the first visit); otherwise the card says so. Nothing standing out reads "Nothing unusual this week". Words: `lib/highlights/text.ts` (goals are never "conversions"; buyers are purchases). The overview reads its stats through `memoizeReads`, so this card and "Why did it change?" share their queries.

## Why did it change?

Under the overview chart, a card says in plain words why visitors moved against the previous period: "Visitors are up 47% (+650). Most of the rise came from news.ycombinator.com (+755), landing on /blog/cookieless-analytics." Up to three tiles name the drivers (a source, entry page, country or device) with before and after bars, and each filters the dashboard by it. It follows the page's filters.

How it decides (`lib/insights/explain.ts`, pure and tested): every value of the Sources, Entry pages, Countries and Devices breakdowns in both periods is scored by its excess, `current - previous × (site's current / previous)`, so a value that only grew with the rest of the site is never the reason. A driver moved with the total, carries at least 20% of the change and at least 15% of it beyond the site's own rate; one per dimension, sources first when close. When a source leads, a second read of its entry pages says where its visitors landed. Changes under 10% or 10 visitors are "steady"; a real change with no driver is "spread across sources, pages and countries". The words come from `lib/insights/text.ts`, shared with traffic alerts.

## Site health

A live site that stops being counted tells its owners and admins, in the dashboard and by email, without any setup (`lib/site-health`, tables in `db/postgres/034_site_health.sql`).

- **Signals.** The collector notes, per site, what it refuses and why (an origin that is not allowed, broken or mismatched batches, ids sent to a Private mode site) and, for Product mode sites, whether the tag sends visitor ids. Writes are throttled to one per site and signal every 5 minutes per collector instance and never fail a request (`packages/sites/src/health.ts`). Requests without an `Origin` (not a browser page) and rate or plan limits are not noted. Neither is the owner's own machine: an origin that is not allowed but is `localhost`, a loopback or private IP (`127.0.0.1`, `192.168.x.x`, `10.x`, `[::1]`) or a local-only name (`.local`, `.test`, `.localhost`) gets a quiet `202` with nothing counted (`isDevOrigin` in `packages/sites/src/dev-origin.ts`); adding one to Allowed origins counts it like any other.
- **Checks.** `/api/cron/site-health` runs hourly (with every other job, so the databases can sleep in between), after the traffic alerts. One grouped ClickHouse read finds each site's counted visits over 8 days; only sites quiet for 5 minutes or more are looked at further. A site is **stopped** after an hour without a counted visit when the same clock hours of up to 7 earlier days would usually hold at least 10 (a site quiet at night is never called stopped at night; with under a day of history its rate so far is used). It is **refused** when refusals began within 15 minutes of the last counted visit, were seen in the last hour, and at least 3 visits were due: a developer's `localhost` or a translation proxy that is refused every day while the site counts never raises it.
- **Incidents.** One row per site. Opening one emails the owners and admins (claimed before sending, at most one problem email a day per site); it closes once a visit is counted after it opened, with a short "counted again" email to those who were told.
- **Dashboard.** Every site page shows an open incident, visits refused in the last hour with nothing counted since (at once, before the job runs, so a wrong origin shows during install), or, for a Product mode site whose tag sends no ids, the tag to use instead. Site settings say the same under Tracking mode. The X on a notice closes it for that site in that browser (cookie `lb_hide_notice_<siteId>`, holding the closed notices' keys, `lib/site-health/dismiss.ts`); the server leaves it out from then on until a different problem comes up: a new incident, another refused origin, or a new run of missing ids.

## Traffic alerts

A site can have up to 20 alerts (`lib/alerts`, table `db/postgres/030_traffic_alerts.sql`), checked hourly by `/api/cron/traffic-alerts`:

- **spike**: visitors in the last hour reach the threshold ("someone is linking to us"); an hour, so no spike falls between two hourly checks. At most one every 12 hours per alert.
- **drop**: visitors in the last 24 hours fall below the threshold while the 24 hours before reached it, which usually means the tracking script was removed or the site is down. A site that was always quiet never fires one. At most one a day.

Each alert goes to one channel: **email** (the workspace's owners and admins), **Slack** (an incoming webhook URL) or a **webhook** (a JSON `POST` with `type` `traffic.spike` or `traffic.drop`, the site, `visitors`, `previous_visitors`, `threshold`, `window_minutes`, `at`, `dashboard_url`, a ready-made `text` and an `explanation` with the reason and its drivers). Every channel adds the reason when there is one ("Why: most of the rise came from news.ycombinator.com, a new source."), comparing a spike's hour with the same hour a day earlier and a drop's day with the day before; if it cannot be worked out the alert still goes out. Webhooks are signed like Stripe's: `X-LogBeam-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">` with the alert's own `whsec_` secret. Slack and webhook URLs must be public `https://` addresses (no private, loopback or link-local hosts, no redirects followed), and they and the signing secret are sealed with `LOGBEAM_SECRETS_KEY`; without that key only email alerts can be added. A run claims an alert before sending it (compare-and-set on `last_fired_at`), so overlapping runs never send it twice, and a failed send is retried on the next run.

Scripts manage them with an access token: `GET /api/v1/alerts?site_id=...` lists them (URLs shown only by host), and `POST /api/v1/alerts` with `{"kind": "spike", "threshold": 500, "channel": "webhook", "target": "https://..."}` adds one ("Read and add" tokens), answering a webhook alert's `signing_secret` once. Like every token API it cannot delete. 60 requests a minute per token.

### Extra alert emails

Owners and admins always get email alerts and site health emails. Under Traffic alerts > Who gets alert emails, anyone but a viewer can add up to 10 more addresses per site (`lib/alert-emails`, table `db/postgres/037_alert_recipients.sql`), for people outside the workspace such as a developer or an agency:

- **Confirm first.** A new address gets one email saying who added it, with a link to `/alert-emails/confirm`. Opening the link changes nothing (mail scanners open links); the person presses Confirm, or "No, don't send me these", which turns the address off so the site cannot ask again by resending. Links work for 7 days and only their SHA-256 hash is stored. Nothing else is sent before confirming.
- **Anti-spam limits.** 20 confirmation emails per site a day, 3 per address a day across all sites (the shared `auth_rate_limits` table), at most one resend every 10 minutes, and addresses that are already owners or admins are refused.
- **Stop any time.** Every alert to an extra address carries a "Stop alerts about <domain>" link (`/alert-emails/stop`, asks first) and, on https installs, `List-Unsubscribe` one-click headers that POST to `/api/alert-emails/stop`. A stopped address stays listed as "Turned off" until removed.
- Someone who is both an extra address and an owner or admin gets one email. Deleting the site deletes its addresses.

## Stats API

Read-only JSON reports for scripts, internal dashboards and spreadsheets, with any access token that can read (Settings > AI access), as `Authorization: Bearer lb_at_...`. Same numbers as the dashboard and the MCP tools: all three go through one reader (`createAnalyticsReader` in `lib/mcp-core.ts`) on the dashboard's own queries. Logic in `lib/stats-api.ts`.

| Endpoint | Answers |
|---|---|
| `GET /api/v1/sites` | The sites the token can read |
| `GET /api/v1/stats/overview` | Visitors, page views, visits, bounce rate and median visit duration, each with the previous period, plus a time series |
| `GET /api/v1/stats/breakdown?dimension=...` | Rows by `page`, `entry_page`, `exit_page`, `source`, `utm_source`, `utm_medium`, `utm_campaign`, `country`, `device`, `browser`, `os` or `hostname` |
| `GET /api/v1/stats/goals` | Each goal's converting visitors, conversions and conversion rate |
| `GET /api/v1/stats/funnels` | Each funnel's visitors per step |
| `GET /api/v1/stats/events` | Custom events; `?event=signup` lists its properties, `&property=plan` its values |
| `GET /api/v1/stats/revenue?by=source\|landing\|campaign` | Revenue totals with the previous period, and attribution |
| `GET /api/v1/stats/visitors` | Most recently active visitors |

Every report takes `site_id` (optional for one-site tokens), `period` (`24h`, `today`, `yesterday`, `7d`, `30d`, `90d`; default `7d`) or `from` and `to` (`YYYY-MM-DD` in the site's time zone), and `limit` (1 to 100, default 10) where it lists rows. `overview` and `breakdown` take the dashboard's filters as they appear in its URL: `f_<dimension>` (is), `fn_` (is not), `fc_` (contains) and `fnc_` (does not contain), e.g. `f_country=IN&fc_page=/blog`, and `prop.<name>` for a custom event property, e.g. `f_prop.plan=pro`; `(none)` matches an empty value. Unknown filter names are refused rather than ignored, so a typo never returns unfiltered numbers. Keys are snake_case; rates are percentages with one decimal, `null` when there is nothing to divide by. 600 requests an hour per token.

## Exclusion rules API

Scripts can keep a site's exclusion rules (traffic the collector drops before storing it: the owner's IP or range, a country, a page pattern like `/admin/**`, a hostname like `staging.example.com` or `*.preview.example.com`; see the collector README) up to date with an access token:

- `GET /api/v1/exclusions?site_id=...` lists the rules, oldest first. Any token that can read.
- `POST /api/v1/exclusions` with `{"kind": "ip", "value": "203.0.113.7"}` (`kind` is `ip`, `country`, `path` or `hostname`) adds one; "Read and add" tokens only. Values come back normalized (`203.0.113.77/24` is stored as `203.0.113.0/24`). Sending a rule that exists answers 200 with it, so retries never stack duplicates; a site holds up to 100.

`site_id` may be left out when the token has one site. 60 requests a minute per token. Like every token API, it cannot delete. Logic in `lib/exclusions-api.ts`; the rules engine is in `packages/sites`.

## Chart notes

A note pins a sentence to one day (in the site's time zone) ("Launched on Product Hunt"). Notes show as markers on the overview chart (a number when several share a day) and in a list under it, where owners, admins and members can add and delete them; viewers only read. Up to 500 per site, 280 characters each. Stored in Postgres (`db/postgres/008_chart_notes.sql`), or in memory with sample notes in demo mode. If the notes cannot be read, the charts still load.

Deploy pipelines and scripts can add notes with `POST /api/v1/notes` and a "Notes only" access token (Settings > AI access): `{"text": "Deployed v2.3"}`, plus `site_id` when the token has several sites and `day` (`YYYY-MM-DD`) for a day other than today. Sending the same note again answers 200 with the existing one, so retries never stack duplicates. 30 requests a minute per token. "Read and add" tokens can also add notes, goals and funnels through the MCP tools. No token can delete anything.

## Site time zone

Each site has an IANA time zone (default UTC, set in site settings, `db/postgres/009_site_timezone.sql`), and every day on its dashboard is a day in that zone: "Today" and the other presets, custom ranges, chart buckets (local hours and days, 23 or 25 hours long around daylight saving changes), unique visitors per day, visits and sessions, funnels' "same day", notes, email report periods, CSV exports and the MCP tools (each answer's `period.time_zone`). `resolveRange(params, now, timeZone)` builds the range; ClickHouse binds the zone as `{tz:String}` in `toDate(ts, tz)` and `toStartOfDay/Hour(ts, tz)`, and the memory adapter uses `lib/timezone.ts`. The parity test runs both adapters in Kolkata (+5:30), Los Angeles and Adelaide (+10:30). The collector rotates Private mode visitor ids at the site's midnight too (`privateVisitorId(..., timeZone)`), so one visit across UTC midnight stays one visitor. Changing a site's zone recounts past days in the new zone; Private mode ids collected before the change rotated at the old midnight. Billing usage and retention still use UTC months.

## Last 24 hours

The first date preset, `?range=24h` (also `period: "24h"` in the MCP tools), is the 24 local hours ending with the current one: 24 hourly buckets, the last still filling up. Hours follow the site's time zone, so in a zone like UTC+05:30 they start at half past the UTC hour, the same as the buckets of "Today". The change is measured against the 24 hours before, up to the same minute. Imported daily totals (Umami, PostHog, Plausible) have no time of day, so, as everywhere, they only count for local days the range covers whole, which here is at most today.

## All metrics

The overview chart has a Chart, Table and All metrics switch. All metrics draws one small chart per metric, each on its own scale, with the period total, the change against the previous period and the busiest bucket: unique visitors, pageviews and views per visitor (pageviews divided by visitors; for a period it is the total over the total, not the mean of the days). Metrics are defined in `lib/stats/metrics.ts`; add one there and it appears.

## Public share link

Site settings can create one public, read-only link per site (`/share/<token>`, `lb_share_` plus 192 random bits). It shows the overview (chart, pages, sources, devices, countries, events, active times) with the date range picker, and nothing else: no visitors list or journeys, goals, funnels, revenue or settings, and no way to change anything. Turning the link off or replacing it stops the old one at once. The page is `noindex` and sends no referrer. Stored in Postgres (`db/postgres/010_share_links.sql`) or in memory in demo mode; a deleted site's link stops working.

## Launch mode

The Launch tab (`/dashboard/<siteId>/launch`) watches a launch on Product Hunt, Hacker News, X, Reddit, LinkedIn or anywhere else. Pick the platform, a name, the post link, when it starts (now, or a time in the site's time zone up to 90 days ahead) and how long it lasts (12 hours to 7 days), and which goal counts as a sign-up. The room (`/launch/<id>`) shows a live clock, visitors, visitors from the platform's own hosts (`lib/launches/platforms.ts`), the pace against the hourly average of the 7 days before, sign-ups (or revenue), visitors per hour, and sources, landing pages, countries and devices. It re-reads itself every 20 seconds while live and the tab is visible; "End now" stops the window early. Every number is computed from events at read time over the window (`lib/launches/room.ts`), so only the window, labels and recap token are stored (`db/postgres/032_launches.sql`, up to 100 launches a site).

"Public recap" makes `/recap/<token>` (32 random bytes): the same numbers under the LogBeam logo, with a one-sentence summary, a share image (`opengraph-image.tsx`), and a "Post on X" button. It shows totals only, never single visitors; turning it off stops the link, and turning it on again makes a new one. The page is `noindex` and sends no referrer. In demo mode every site gets a live Product Hunt launch that began at 08:00 UTC and a Show HN two days ago.

## Payment providers (Dodo Payments, Stripe, Polar)

Site settings (`#payments`) connect Dodo Payments, Stripe and Polar so purchases and refunds arrive without calling `/v1/revenue`. Each takes two steps, because a provider shows a signing secret only once our URL is added there: "Connect …" makes the site's webhook URL (`<collector>/v1/webhooks/<provider>/lb_wh_…`), then the owner pastes the endpoint's `whsec_` secret, which is stored sealed with `LOGBEAM_SECRETS_KEY` (32 bytes, base64, the same on the collector). Without that key and with Postgres, the section explains what to set. Needs Product mode. The checkout should carry `metadata: { logbeam_visitor_id: logbeam("visitorId") }` (for Stripe subscriptions, `subscription_data.metadata`) so each payment is tied to its visits; the events to send and the checkout code per provider are in `app/dashboard/[siteId]/settings/payment-providers.ts`. See apps/collector/README.md for what is stored.

## Google Search Console

Settings > Search Console connects a site to its Google Search Console property (`lib/search-console`). "Connect Google" (`/api/sites/<id>/search-console/connect`, anyone but viewers) sends the person to Google's consent screen for read-only Search Console (`webmasters.readonly`, plus `openid email` to show whose account it is). Google comes back to `/api/google/callback`, the one redirect URI to register in the Google Cloud OAuth client, with a `state` signed by a key derived from `LOGBEAM_SECRETS_KEY` and bound to the browser by an HttpOnly nonce cookie. The refresh token is sealed with `LOGBEAM_SECRETS_KEY` (`db/postgres/035_search_console.sql`), and the property is picked by itself when one clearly is the site's (Domain property first, then the https root with or without www), otherwise from a list. Search data is read from Google when a report is opened, never copied; access tokens are cached per site for their hour. When Google refuses the refresh token (access removed, password changed), the site is marked "Needs reconnecting". Disconnecting revokes the token at Google.

Needs `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `LOGBEAM_SECRETS_KEY`; without them the page says connecting is not switched on. For local end-to-end runs, `LOGBEAM_GOOGLE_ENDPOINTS` (JSON with `auth`, `token`, `revoke`, `webmasters`) points at a fake Google; it is ignored in production.

## AI search

The **AI search** tab (`/dashboard/<id>/ai-search`, `lib/ai-search`) joins what AI reads with what AI sends back, page by page and company by company. It shows the three steps of being found through AI: **crawled** (training, indexing and general crawlers), **read live** (fetch crawlers such as ChatGPT-User or Claude-User opening a page while answering someone) and **visited** (people clicking a link in an AI answer), with visits per 100 live reads between the last two. Below: each AI company's reads against the visitors its assistants sent (`assistants.ts` maps assistant hosts to the crawler provider names), pages rising in AI answers, pages read a lot but rarely linked (under half the visits the site's own rate predicts, at least 5 live reads), and every page with who reads it, who sends it visitors and its status.

Reads come from `CrawlerStats.pages` (crawler requests per path, provider and purpose) and `AiReferralStats.aiReferrals` (visits whose first page view came from an AI assistant, by host and landing page), both in the ClickHouse and memory adapters and covered by the parity tests. Without crawler tracking the page still shows the visits side and says how to add the rest.

## AI crawlers

AI crawlers (GPTBot, ClaudeBot, PerplexityBot and others) do not run JavaScript, so the tracking script never sees them. The site's own server reports the requests it serves to `services/crawlerd` with a per-site crawler key (`lb_crawl_`, created in site settings, stored as a SHA-256 hash in `db/postgres/013_crawler_keys.sql`). crawlerd keeps only known AI crawlers and writes them to ClickHouse `crawler_requests` (`db/clickhouse/002_crawler_requests.sql`).

The AI crawlers tab (`/dashboard/<siteId>/crawlers`) shows requests (with the change against the previous period), pages crawled and providers, a stacked bar chart per purpose (AI fetches, indexing, training, general crawling), and the requested pages, filtered by purpose and provider. Requests are counted with `uniqExact(event_id)`, so a retried batch counts once. Set `LOGBEAM_CRAWLER_URL` to where crawlerd runs (default `https://crawl.logbeam.io`) so the setup snippet in settings points at it. `lib/crawlers/parity.integration.test.ts` checks the ClickHouse queries against the memory adapter (see "Checking ClickHouse SQL against a real server").

## Report filters

Click any row in the overview panels (a source, page, country, device...) to filter the whole overview by it, or use "Add filter" to pick a dimension, an operator and a value (values on screen are suggested; a country can be typed by name). Operators are **is**, **is not**, **contains** and **does not contain** (the contains ones ignore case; countries get is and is not only, since they are stored as codes). Clicking the operator in a chip flips it (is to is not, contains to does not contain), and × removes the filter. All filters must hold, several on one dimension included, up to 20.

Filters live in the URL, one parameter per dimension and operator: `f_<dimension>` (is), `fn_<dimension>` (is not), `fc_<dimension>` (contains) and `fnc_<dimension>` (does not contain), with `(none)` for the empty value of is / is not, such as direct traffic. So a filtered view can be bookmarked or shared, and the export link carries it. AI referral rows filter by their source host.

Custom event properties filter too, with the property's name after `prop.`: `f_prop.plan=pro` keeps visits in which an event (a custom event or a page view sent with props) had `plan` = `pro`, so "where did pro sign-ups come from" is one URL. Values read as in the event property report (numbers and booleans as their JSON text, `3`, `true`). A property filter picks visits and never narrows page views by itself, and its negated forms keep visits with no matching event: `fn_prop.plan=pro` is every visit without a pro sign-up, visits without the property included. Property names are 1 to 64 letters, digits or `_ $ : . @ -`. Saved segments, export links and the Stats API carry them like any other filter; there is no picker for them in "Add filter" yet.

A filter picks visits (a visitor's page views on one day in the site's time zone): entry dimensions by the visit's first page view, `exit_page` by its last, and page-view dimensions (page, hostname, device, browser, OS, country) by any page view. Every operator works the same way, so "Page is not /pricing" keeps visits with a page view other than /pricing and counts those views. Page-view filters also narrow the page views counted, so "Page is /pricing" counts views of /pricing, while Sources shows where those visits came from and bounce rate covers the whole visits. Rules in `lib/stats/filters.ts`; both adapters are checked against each other in the parity test. Custom events, active times and revenue are not filtered yet.

## View all

A report card on the overview shows its top 10 rows; when there are more, "View all" opens the whole list of the selected tab in a drawer (`?details=<dimension>`, such as `?details=utm_campaign`, server-rendered so the link can be shared). It loads up to 500 rows ranked by visitors and shows each row's visitors, page views and share of all the period's visitors (pages can add up to more than 100%, as one visitor can see many pages). A search box narrows the list as you type, matching the shown name or the stored value (so "germany" and "DE" both find Germany). Clicking a row filters the report by it and closes the drawer. Active filters apply to the list too. Logic in `lib/dashboard/details.ts`.

## Saved segments

A segment is a named set of report filters ("Blog readers outside India") that anyone in the workspace can apply from the Segments menu next to "Add filter". Applying one replaces the page's filters and keeps the range and tabs; while the page shows exactly a segment's filters, the menu shows its name. Owners, admins and members save the current filters under a new name and delete segments; viewers apply them. Names are unique per site whatever their case, up to 60 characters, and a site holds up to 50. Stored in Postgres (`db/postgres/028_segments.sql`, the filters as their query string so they read back with the same rules as a URL), or in memory in demo mode. If segments cannot be read, the report still loads. Logic in `lib/segments/`.

## Sessions list

The Visitors page has a Sessions tab: every session of the period (a visitor's activity with no gap over 30 minutes, within one day, the same rule as bounce rate and visit duration), newest first, with where it came from, the landing page, device, page views, events and duration. A row opens a drawer (`?session=<start ms>~<visitor id>`, server-rendered, so it works without JavaScript and can be shared) with the source, UTM tags, entry and exit page, and the session's steps as a timeline, plus a link to the visitor's whole journey. `StatsSource.sessions` is in both adapters and covered by the parity test.

## Event drawer

Clicking a custom event on the overview opens its drawer (`?event_detail=<name>`, server-rendered like the session drawer, both built on `components/drawer.tsx`): events and visitors, a bar chart over the range, the pages it fired on, the sources of the visits it happened in (each visit once, under the source of its first page view), devices, countries and the 20 latest occurrences with their properties and a link to the visitor. "Break down by property" opens the existing property breakdown in the card. `EventStats.eventDetail` is in both adapters and in the parity test.

## Importing data from Umami, PostHog and Plausible

Site settings has an **Import data** page (`/dashboard/<site>/settings/import`). It creates an import (`site_imports`, `db/postgres/024_site_imports.sql`) and a one-hour upload token, and the browser sends the export file straight to the Go import service (`services/importd`), which stores the events tagged with the import's id. The list refreshes while an import runs and shows what was imported, what was left out because LogBeam already had those days, and what was skipped. **Remove** deletes an import's events from ClickHouse (needs the same `ALTER DELETE` grant as the retention job). Viewers see the list but cannot import or remove.

Settings: `LOGBEAM_IMPORT_SECRET` (at least 32 characters, the same value as importd's) turns the page on; `LOGBEAM_IMPORT_URL` is importd's address (default `https://import.logbeam.io`). In demo mode the page works against an in-memory list, but uploads need a running importd. Imported events follow the plan's data retention like any others: history older than the plan keeps is removed by the daily retention job.

Plausible exports daily totals, not events, so a Plausible import (a ZIP from Plausible's CSV export) is stored in ClickHouse `imported_daily` (`db/clickhouse/004_imported_daily.sql`) and its counters count days. `lib/stats/imported.ts` adds those days to the reports they can answer (`withImported` wraps the ClickHouse store): totals, the daily chart, breakdowns other than hostname, bounce rate and visits, and custom event names, for days a range covers whole and only when no filter is set. Goals, funnels, sessions, visitor lists and hour charts use collected events only. A day LogBeam already has, collected or imported, is left out of a Plausible import whole. Remove and the retention job delete from `imported_daily` too, so the website's ClickHouse user needs the `ALTER DELETE` grant on both tables.

## Export to CSV

**Export** next to the range picker on the overview downloads a ZIP of CSV files for the selected range and filters (`GET /api/sites/<siteId>/export`, any member of the workspace, viewers included): `summary.csv` (visitors, pageviews, visits, bounce rate, visit duration), `visitors.csv` (per day, or per hour for short ranges, in the site's time zone), one file per breakdown (pages, entry and exit pages, hostnames, sources, AI sources, UTM tags, devices, browsers, operating systems, countries; up to 1,000 rows each) and `custom_events.csv`. Custom events cannot be filtered yet, so a filtered export leaves that file out. Text cells that a spreadsheet would run as a formula get a leading apostrophe. The ZIP is written in `lib/export/zip.ts` (stored, no compression), so it needs no extra dependency on Workers.

## Connect Claude by signing in (MCP OAuth)

Claude.ai, Claude Desktop, Claude Code, Cursor and other MCP clients can connect to `/api/mcp` without a pasted token: add `https://<your LogBeam>/api/mcp` as a custom connector, sign in to LogBeam, pick the websites and read or read-and-add access, and press Allow. The engine is `packages/oauth` (OAuth 2.1 with PKCE, dynamic client registration RFC 7591, metadata RFC 8414 and RFC 9728, resource indicators RFC 8707); this app adds the endpoints:

- `/.well-known/oauth-protected-resource/api/mcp` and `/.well-known/oauth-authorization-server`: discovery. A request to `/api/mcp` without a valid token answers 401 with `WWW-Authenticate: Bearer resource_metadata="…"`, which is how clients find them.
- `POST /api/oauth/register` (20 per address per hour), `GET /oauth/authorize` (the consent page; signs you in first), `POST /api/oauth/token` (form-encoded or JSON).
- Access tokens (`lb_oat_`) last an hour, refresh tokens (`lb_ort_`) 60 days and rotate on every use; a reused refresh token disconnects the app. Tokens are stored hashed (db/postgres/025_oauth.sql).
- A connection keeps working only while its person is a member; viewers can give read access only, and a connection loses write access if its person becomes a viewer.
- Settings > AI access lists connected apps. Owners and admins can disconnect any, others their own. The daily retention run also clears expired codes and tokens.

`LOGBEAM_APP_URL` must be exactly the public address: clients check that the `resource` and `issuer` in the metadata match the address they were given.
