import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { usageAlerts } from "@/lib/usage-alerts";

export const dynamic = "force-dynamic";
// Walks every workspace; give it room on serverless hosts.
export const maxDuration = 300;

/**
 * Hourly job: sends the quota emails due. Needs `Authorization: Bearer $CRON_SECRET`, like /api/cron/retention;
 * 404 when CRON_SECRET is not set.
 */
async function handle(req: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const alerts = usageAlerts();
  if (!alerts) return NextResponse.json({ skipped: "billing_disabled" });
  return NextResponse.json(await alerts.run(), { headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
