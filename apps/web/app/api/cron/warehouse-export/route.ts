import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { warehouseExports } from "@/lib/warehouse";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Hourly: writes each finished UTC day every warehouse export still owes (lib/warehouse). A day is due once,
 * so most runs write nothing; a failed one is tried again the next hour. Needs `Authorization: Bearer $CRON_SECRET`,
 * like the other cron routes; 404 when CRON_SECRET is not set.
 */
async function handle(req: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const engine = warehouseExports();
  if (!engine) return NextResponse.json({ skipped: "no_secrets_key" });
  return NextResponse.json(await engine.run(), { headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
