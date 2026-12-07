import { cronAuthorized } from "../cron-auth";
import type { RunTally } from "./runner";

export type ReportsCronResponse = { status: 200; body: RunTally } | { status: 401 | 404 | 500; body: { error: string } };

/** Framework-free core of /api/cron/email-reports, so auth and error mapping are unit tested. */
export async function handleReportsCron(req: { authorization: string | null; secret: string | undefined; run: () => Promise<RunTally> }): Promise<ReportsCronResponse> {
  if (!req.secret) return { status: 404, body: { error: "Not found" } };
  if (!cronAuthorized(req.authorization, req.secret)) return { status: 401, body: { error: "Unauthorized" } };
  try {
    const tally = await req.run();
    console.info("[email-reports]", JSON.stringify(tally));
    return { status: 200, body: tally };
  } catch (e) {
    console.error("[email-reports] run failed", e);
    return { status: 500, body: { error: "Email reports run failed. Check the server logs." } };
  }
}
