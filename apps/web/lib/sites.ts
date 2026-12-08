import "server-only";
import { createSiteService, type Site, type SiteDirectory, type SiteService, type SiteStore } from "@logbeam/sites";
import { notFound } from "next/navigation";
import { getCurrentWorkspace } from "./auth";
import { createSiteStoreFromEnv } from "./sites-core";

const g = globalThis as unknown as { __logbeamSites?: { store: SiteStore & SiteDirectory; service: SiteService } };
function init() {
  if (!g.__logbeamSites) {
    const store = createSiteStoreFromEnv();
    g.__logbeamSites = { store, service: createSiteService(store) };
  }
  return g.__logbeamSites;
}

export const sites = (): SiteService => init().service;
/** Raw store, for billing: getWorkspaceIdForSite(siteId) and listSiteIds(workspaceId). */
export const siteStore = (): SiteStore => init().store;
/** Every site of every workspace, for the retention job. */
export const siteDirectory = (): SiteDirectory => init().store;

/** The site in the URL, if it belongs to the signed-in user's workspace; 404 otherwise. */
export async function getSiteForPage(siteId: string): Promise<{ site: Site; workspaceId: string }> {
  const workspace = await getCurrentWorkspace();
  const site = await sites().get(workspace.id, siteId);
  if (!site) notFound();
  return { site, workspaceId: workspace.id };
}
