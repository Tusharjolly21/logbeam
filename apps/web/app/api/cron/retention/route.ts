import { handleRetentionCron } from "@/lib/retention/handler";
import { retentionRun } from "@/lib/retention";
import { oauth } from "@/lib/oauth";

export const dynamic = "force-dynamic";
// Counting and queueing deletes takes seconds, not minutes; the deletes themselves run inside ClickHouse.
export const maxDuration = 300;

/**
 * Daily data retention: deletes events older than each workspace's plan allows, and events of deleted
 * sites. Call it once a day with `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends exactly that
 * as a GET; any other scheduler can POST). Returns 404 when CRON_SECRET is not set.
 * The same run also clears expired sign-in codes and tokens of connected AI apps.
 */
async function run(request: Request): Promise<Response> {
  const res = await handleRetentionCron({
    authorization: request.headers.get("authorization"),
    secret: process.env.CRON_SECRET,
    run: retentionRun(),
  });
  if (res.status !== 401 && res.status !== 404) await purgeOAuth();
  return Response.json(res.body, { status: res.status, headers: { "cache-control": "no-store" } });
}

/** Best effort: a failure here must not fail the retention run, and the next day's run catches up. */
async function purgeOAuth(): Promise<void> {
  try {
    const removed = await oauth().purge();
    console.info("[retention] oauth purge", JSON.stringify({ removed }));
  } catch (e) {
    console.error("[retention] oauth purge failed", e);
  }
}

export const GET = run;
export const POST = run;
