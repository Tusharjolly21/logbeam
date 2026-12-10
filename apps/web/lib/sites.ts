import "server-only";
import { createSiteService, type Site, type SiteDirectory, type SiteService, type SiteStore } from "@logbeam/sites";
import { notFound } from "next/navigation";
import type { Workspace } from "@logbeam/auth";
import { getCurrentWorkspace } from "./auth";
import { isPublicDemo, PUBLIC_DEMO_SITE } from "./demo/public-demo";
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

/** A site page's site, and what the person looking at it may do there. */
export interface SitePage {
  site: Site;
  workspaceId: string;
  /** Their role in the site's workspace. The public demo's visitors are viewers. */
  role: Workspace["role"];
  /** True on the public demo, which needs no account and changes nothing. */
  demo: boolean;
}

/** The site in the URL, if it belongs to the signed-in user's workspace, or the public demo for anyone; 404 otherwise. */
export async function getSiteForPage(siteId: string): Promise<SitePage> {
  if (isPublicDemo(siteId)) return { site: PUBLIC_DEMO_SITE, workspaceId: PUBLIC_DEMO_SITE.workspaceId, role: "viewer", demo: true };
  const workspace = await getCurrentWorkspace();
  const site = await sites().get(workspace.id, siteId);
  if (!site) notFound();
  return { site, workspaceId: workspace.id, role: workspace.role, demo: false };
}
