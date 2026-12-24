import { NextResponse } from "next/server";
import { trafficAlerts } from "@/lib/alerts";
import { cronAuthorized } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Hourly (apps/cron): checks each traffic alert and sends the ones that fire (lib/alerts). Needs
 * `Authorization: Bearer $CRON_SECRET`, like the other cron routes; 404 when CRON_SECRET is not set.
 */
async function handle(req: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await trafficAlerts().run(), { headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
