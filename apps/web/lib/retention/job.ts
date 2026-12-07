import { retentionCutoff } from "./cutoff";
import type { RetentionDeps, RetentionGroup, RetentionReport } from "./types";

/**
 * One retention run, meant to be scheduled daily:
 * 1. Deletes each site's events older than its workspace's plan retention.
 * 2. Deletes events of sites that no longer exist (the delete-site path tries this at once; this
 *    catches a failed attempt and events the collector accepted from its site cache afterwards).
 *
 * Stored site ids are read before the site list on purpose: a site created between the two reads is
 * then in the site list, so a brand-new site can never be mistaken for a deleted one.
 */
export async function runRetention({ sites, purger, policy, now }: RetentionDeps): Promise<RetentionReport> {
  if (await purger.isBusy()) return { status: "busy" };

  const stored = new Set(await purger.listSiteIds());
  const known = await sites.listAllSites();

  const sitesByWorkspace = new Map<string, string[]>();
  for (const site of known) {
    if (!stored.has(site.id)) continue;
    sitesByWorkspace.set(site.workspaceId, [...(sitesByWorkspace.get(site.workspaceId) ?? []), site.id]);
  }

  const sitesByMonths = new Map<number, string[]>();
  const failedWorkspaces: string[] = [];
  for (const [workspaceId, ids] of sitesByWorkspace) {
    let months: number | null;
    try {
      months = await policy(workspaceId);
    } catch (e) {
      console.error(`[retention] policy lookup failed for workspace ${workspaceId}`, e);
      failedWorkspaces.push(workspaceId);
      continue;
    }
    if (months === null) continue;
    sitesByMonths.set(months, [...(sitesByMonths.get(months) ?? []), ...ids]);
  }

  const retention: RetentionGroup[] = [];
  for (const [months, ids] of [...sitesByMonths].sort(([a], [b]) => a - b)) {
    const cutoff = retentionCutoff(now, months);
    const rows = await purger.deleteBefore(ids, cutoff);
    retention.push({ months, cutoff: cutoff.toISOString(), sites: ids.length, rows });
  }

  const knownIds = new Set(known.map((s) => s.id));
  const orphans = [...stored].filter((id) => !knownIds.has(id));
  // An empty site list next to stored events is far more likely a misconfigured DATABASE_URL than a
  // workspace-wide wipe, so refuse rather than delete everything.
  if (orphans.length > 0 && known.length === 0) {
    return { status: "done", retention, orphans: { sites: 0, skipped: "no_known_sites" }, failedWorkspaces };
  }
  if (orphans.length > 0) await purger.deleteSites(orphans);
  return { status: "done", retention, orphans: { sites: orphans.length }, failedWorkspaces };
}
