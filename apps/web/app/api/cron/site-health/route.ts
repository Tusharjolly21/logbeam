import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { siteHealthMonitor } from "@/lib/site-health";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Hourly (apps/cron): finds live sites that stopped being counted or whose visits are refused, tells their owners and
 * admins once, and again when counting is back (lib/site-health). Needs `Authorization: Bearer $CRON_SECRET`, like
 * the other cron routes; 404 when CRON_SECRET is not set.
 */
async function handle(req: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await siteHealthMonitor().run(), { headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
