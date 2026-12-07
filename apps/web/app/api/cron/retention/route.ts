import { handleRetentionCron } from "@/lib/retention/handler";
import { retentionRun } from "@/lib/retention";

export const dynamic = "force-dynamic";
// Counting and queueing deletes takes seconds, not minutes; the deletes themselves run inside ClickHouse.
export const maxDuration = 300;

/**
 * Daily data retention: deletes events older than each workspace's plan allows, and events of deleted
 * sites. Call it once a day with `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends exactly that
 * as a GET; any other scheduler can POST). Returns 404 when CRON_SECRET is not set.
 */
async function run(request: Request): Promise<Response> {
  const res = await handleRetentionCron({
    authorization: request.headers.get("authorization"),
    secret: process.env.CRON_SECRET,
    run: retentionRun(),
  });
  return Response.json(res.body, { status: res.status, headers: { "cache-control": "no-store" } });
}

export const GET = run;
export const POST = run;
