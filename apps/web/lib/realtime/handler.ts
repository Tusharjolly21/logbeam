import type { RealtimeOptions, RealtimeSnapshot, RealtimeSource } from "./types";

export type RealtimeResponse =
  | { status: 200; body: RealtimeSnapshot }
  | { status: 401 | 404 | 503; body: { error: string } };

export interface RealtimeRequest {
  /** Signed-in user id, or null when there is no valid session. */
  userId: string | null;
  /** Site the caller asked for. */
  siteId: string | null;
  /** Whether the signed-in user may read this site. */
  canRead: (siteId: string) => boolean | Promise<boolean>;
  source: () => RealtimeSource;
  now: Date;
  /** Passed to the source, e.g. tiny limits when only the visitor count is needed. */
  options?: RealtimeOptions;
}

/** Framework-free core of GET /api/realtime, so auth and error mapping are unit tested. */
export async function handleRealtime(req: RealtimeRequest): Promise<RealtimeResponse> {
  if (!req.userId) return { status: 401, body: { error: "Not signed in" } };
  // 404 rather than 403, so the endpoint does not reveal which site ids exist.
  if (!req.siteId || !(await req.canRead(req.siteId))) return { status: 404, body: { error: "Site not found" } };
  try {
    return { status: 200, body: await req.source().snapshot(req.siteId, req.now, req.options) };
  } catch (e) {
    console.error("realtime query failed", e);
    return { status: 503, body: { error: "Live data is unavailable right now" } };
  }
}
