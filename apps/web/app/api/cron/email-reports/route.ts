import { handleReportsCron } from "@/lib/reports/cron";
import { reportRunner } from "@/lib/reports";

export const dynamic = "force-dynamic";
// Reads each site's numbers once and sends one email per person; give it room on serverless hosts.
export const maxDuration = 300;

/**
 * Hourly job: sends the weekly and monthly email reports that are due (Monday and 1st-of-month
 * mornings in each site's time zone). Needs `Authorization: Bearer $CRON_SECRET`, like the other
 * /api/cron routes; 404 when CRON_SECRET is not set.
 */
async function handle(request: Request): Promise<Response> {
  const res = await handleReportsCron({
    authorization: request.headers.get("authorization"),
    secret: process.env.CRON_SECRET,
    run: () => reportRunner().run(),
  });
  return Response.json(res.body, { status: res.status, headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
