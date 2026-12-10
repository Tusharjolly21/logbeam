import "server-only";
import { getCurrentWorkspace } from "./auth";
import { DEMO_READ_ONLY, PUBLIC_DEMO_SITE_ID } from "./demo/public-demo";
import { sites } from "./sites";

export type SiteAccess = { ok: true; siteId: string } | { ok: false; error: string };

/**
 * For server actions that change a site's settings (goals, funnels): the site must belong to
 * the signed-in user's workspace, and viewers cannot make changes. The site id comes from the
 * form, so it is never trusted without this check.
 */
export async function editableSite(siteId: unknown): Promise<SiteAccess> {
  // Checked before the session, so a signed-out demo visitor gets an answer rather than the sign-in page.
  if (siteId === PUBLIC_DEMO_SITE_ID) return { ok: false, error: DEMO_READ_ONLY };
  const workspace = await getCurrentWorkspace();
  if (workspace.role === "viewer") return { ok: false, error: "Viewers cannot change this site." };
  if (typeof siteId !== "string" || !siteId) return { ok: false, error: "Site not found." };
  const site = await sites().get(workspace.id, siteId);
  return site ? { ok: true, siteId: site.id } : { ok: false, error: "Site not found." };
}
