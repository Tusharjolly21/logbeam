# @logbeam/web

The LogBeam dashboard (Next.js App Router, Tailwind). Today it shows one site: unique visitors and pageviews over a date range, top pages and top referrers, behind a login.

## Run it on sample data

```sh
cp .env.example .env.local
# Quickest: leave DATABASE_URL and CLICKHOUSE_URL empty, set LOGBEAM_DEMO_DATA=1 and LOGBEAM_ALLOW_SIGNUP=1
pnpm dev
```

Open http://localhost:3000/signup and create an account. With `LOGBEAM_DEMO_DATA=1` and no `CLICKHOUSE_URL`, the dashboard runs on 90 days of generated data and shows a "Sample data" badge. Without `DATABASE_URL`, accounts are kept in memory and vanish on restart.

## Run it on real events

Set `CLICKHOUSE_URL` (plus user, password, database) and `LOGBEAM_SITE_ID` to the site whose events the collector writes into `logbeam.events` (schema in `db/clickhouse/001_events.sql`). The dashboard only reads; it sets `readonly=1` on every query.

## How numbers are counted

All query rules live in `lib/stats/clickhouse.ts`, mirrored by `lib/stats/memory.ts` (tests and demo mode).

- **Pageviews**: distinct `event_id` of `type = 'pageview'`, so a retried batch is not double counted. No `FINAL`.
- **Unique visitors**: distinct `visitor_id` per UTC day, summed over the range. Private-mode visitor ids rotate daily, so one person on two days counts twice.
- **Top referrers**: the referrer of each visitor's first pageview of the day (their entry source). Internal navigation and self-referrals count as "Direct / none".
- **Change vs previous period**: compares with the period just before, up to the same point in time, so "today so far" is compared with "yesterday up to now".
- Days and hours are UTC for now. A per-site time zone comes with the sites table.

## Accounts

Login uses `@logbeam/auth` (`packages/auth`) with its Postgres store: set `DATABASE_URL` and apply `db/postgres/001_auth.sql`. Each sign-up gets its own workspace as owner. Sessions are opaque 30-day tokens in the `lb_session` cookie (httpOnly, sameSite lax, secure in production); only their hash is stored, and logging out deletes the session row. Failed logins are limited per IP and email (5 per 15 minutes, per server process for now).

`/signup` only exists when `LOGBEAM_ALLOW_SIGNUP=1`. Pages call `requireUser()` and `getCurrentWorkspace()` from `lib/auth.ts`.

Not yet: password reset, email verification, Google sign-in, invitations. Sites are still one site from env (`LOGBEAM_SITE_ID`) rather than per workspace.
