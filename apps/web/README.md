# @logbeam/web

The LogBeam dashboard (Next.js App Router, Tailwind). Today it shows one site: unique visitors and pageviews over a date range, top pages and top referrers, behind a login.

## Run it on sample data

```sh
cp .env.example .env.local
pnpm hash-password 'a long password'   # paste into LOGBEAM_ADMIN_PASSWORD_HASH
# set LOGBEAM_ADMIN_EMAIL, a 32+ character LOGBEAM_SESSION_SECRET, and LOGBEAM_DEMO_DATA=1
pnpm dev
```

Open http://localhost:3000 and log in. With `LOGBEAM_DEMO_DATA=1` and no `CLICKHOUSE_URL`, the dashboard runs on 90 days of generated data and shows a "Sample data" badge.

## Run it on real events

Set `CLICKHOUSE_URL` (plus user, password, database) and `LOGBEAM_SITE_ID` to the site whose events the collector writes into `logbeam.events` (schema in `db/clickhouse/001_events.sql`). The dashboard only reads; it sets `readonly=1` on every query.

## How numbers are counted

All query rules live in `lib/stats/clickhouse.ts`, mirrored by `lib/stats/memory.ts` (tests and demo mode).

- **Pageviews**: distinct `event_id` of `type = 'pageview'`, so a retried batch is not double counted. No `FINAL`.
- **Unique visitors**: distinct `visitor_id` per UTC day, summed over the range. Private-mode visitor ids rotate daily, so one person on two days counts twice.
- **Top referrers**: the referrer of each visitor's first pageview of the day (their entry source). Internal navigation and self-referrals count as "Direct / none".
- **Change vs previous period**: compares with the period just before, up to the same point in time, so "today so far" is compared with "yesterday up to now".
- Days and hours are UTC for now. A per-site time zone comes with the sites table.

## Login

A stopgap: one admin account from env (`LOGBEAM_ADMIN_EMAIL`, `LOGBEAM_ADMIN_PASSWORD_HASH`, `LOGBEAM_SESSION_SECRET`), a signed 7-day `lb_session` cookie, and a per-process limit of 10 failed attempts per 15 minutes. It will be replaced by `packages/auth` (users, workspaces, revocable sessions); pages only call `requireUser()` from `lib/auth.ts`, so the swap is in one file.
