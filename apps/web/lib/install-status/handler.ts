import { readForSite, type SiteReadAccess, type SiteReadResponse } from "../site-read";
import { toInstallStatus } from "./status";
import type { EventPresenceSource, InstallStatus } from "./types";

export type InstallStatusResponse = SiteReadResponse<InstallStatus>;

export interface InstallStatusRequest extends SiteReadAccess {
  source: () => EventPresenceSource;
  now: Date;
}

/** Framework-free core of GET /api/sites/<siteId>/install-status. */
export function handleInstallStatus(req: InstallStatusRequest): Promise<InstallStatusResponse> {
  return readForSite(req, async (siteId) => toInstallStatus(await req.source().lastEventAt(siteId), req.now), "Could not check for events right now");
}
