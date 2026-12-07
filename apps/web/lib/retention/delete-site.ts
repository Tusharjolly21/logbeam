import type { EventPurger } from "./types";

/**
 * Deletes a site and then its stored events. The site row goes first, so the site stops being shown
 * and accepting events even if the event delete fails; the daily retention run then removes the
 * leftover events as orphans. Returns false when the site was not found in the workspace.
 */
export async function deleteSiteWithEvents(
  deps: { remove: (workspaceId: string, siteId: string) => Promise<boolean>; purger: EventPurger | null },
  workspaceId: string,
  siteId: string,
): Promise<boolean> {
  if (!(await deps.remove(workspaceId, siteId))) return false;
  try {
    await deps.purger?.deleteSites([siteId]);
  } catch (e) {
    console.error(`[retention] could not delete events of site ${siteId} now; the next retention run will`, e);
  }
  return true;
}
