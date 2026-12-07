import { readForSite, type SiteReadAccess, type SiteReadResponse } from "../site-read";
import type { RealtimeOptions, RealtimeSnapshot, RealtimeSource } from "./types";

export type RealtimeResponse = SiteReadResponse<RealtimeSnapshot>;

export interface RealtimeRequest extends SiteReadAccess {
  source: () => RealtimeSource;
  now: Date;
  /** Passed to the source, e.g. tiny limits when only the visitor count is needed. */
  options?: RealtimeOptions;
}

/** Framework-free core of GET /api/sites/<siteId>/realtime, so auth and error mapping are unit tested. */
export function handleRealtime(req: RealtimeRequest): Promise<RealtimeResponse> {
  return readForSite(req, (siteId) => req.source().snapshot(siteId, req.now, req.options), "Live data is unavailable right now");
}
