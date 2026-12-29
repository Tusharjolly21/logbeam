# @logbeam/cron

Runs LogBeam's scheduled jobs on Cloudflare. A Cron Trigger Worker calls the website's `/api/cron/*` routes with `Authorization: Bearer <CRON_SECRET>`, through a service binding to the `logbeam-web` Worker.

| Schedule (UTC) | Route | What it does |
| --- | --- | --- |
| `5 3 * * *` (daily) | `/api/cron/retention` | Deletes events past each plan's retention, and events of deleted sites |
| `5 * * * *` (hourly) | `/api/cron/usage-alerts` | Sends the 80% and 100% quota emails |
| `5 * * * *` (same run) | `/api/cron/email-reports` | Sends the weekly and monthly email reports that are due |
| `5 * * * *` (same run) | `/api/cron/warehouse-export` | Writes each finished UTC day of every warehouse export to the customer's bucket |
| `5 * * * *` (same run) | `/api/cron/traffic-alerts` | Checks traffic spike and drop alerts and sends the ones that fire |
| `5 * * * *` (same run, last) | `/api/cron/site-health` | Tells a live site's owners and admins when it stopped counting or its visits are refused, and when it is back |

Every job runs in the same minute of the hour on purpose. Postgres (Neon) and ClickHouse Cloud bill while they are awake and only sleep after a few quiet minutes (ClickHouse after 15), so jobs every 10 minutes, or spread over the hour, kept both awake around the clock. Keep new jobs on this schedule.

A run fails, and shows as failed in the Worker's logs, when a route does not answer 2xx; the other routes of the same schedule still run. Deploy with `pnpm cf:deploy` after the website, and set `CRON_SECRET` with `wrangler secret put CRON_SECRET`, using the same value as on the website. Self-hosters can call the same routes from any scheduler instead.
