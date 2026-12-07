import { createHash, timingSafeEqual } from "node:crypto";
import type { RetentionReport } from "./types";

export type CronResponse =
  | { status: 200; body: RetentionReport }
  | { status: 401 | 404 | 500 | 503; body: { error: string } };

export interface CronRequest {
  /** The request's Authorization header. */
  authorization: string | null;
  /** CRON_SECRET; the endpoint does not exist without one. */
  secret: string | undefined;
  /** Null when no event store is configured (demo mode). */
  run: (() => Promise<RetentionReport>) | null;
}

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Constant-time comparison; hashing first makes the lengths equal. */
function sameSecret(given: string, expected: string): boolean {
  return timingSafeEqual(digest(given), digest(expected));
}

/** Framework-free core of the scheduled retention endpoint, so auth and error mapping are unit tested. */
export async function handleRetentionCron(req: CronRequest): Promise<CronResponse> {
  if (!req.secret) return { status: 404, body: { error: "Not found" } };
  const token = req.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !sameSecret(token, req.secret)) return { status: 401, body: { error: "Unauthorized" } };
  if (!req.run) return { status: 503, body: { error: "No event store configured: set CLICKHOUSE_URL" } };
  try {
    const report = await req.run();
    console.info("[retention]", JSON.stringify(report));
    return { status: 200, body: report };
  } catch (e) {
    console.error("[retention] run failed", e);
    return { status: 500, body: { error: "Retention run failed. Check the server logs." } };
  }
}
