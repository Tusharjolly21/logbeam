"use server";

import { revalidatePath } from "next/cache";
import { getCurrentWorkspace } from "@/lib/auth";
import { DEMO_READ_ONLY, PUBLIC_DEMO_SITE_ID } from "@/lib/demo/public-demo";
import { sites } from "@/lib/sites";
import { siteErrorMessage } from "@/lib/sites-core";

export type TurnOnResult = { ok: true } | { ok: false; error: string };

/**
 * The "Turn on" button on People and Revenue: switches the site to Product mode (an anonymous id kept in the browser),
 * which linking visits to signed-in users and payments needs. Everything else about the site stays as it is.
 */
export async function turnOnVisitorIds(siteId: string): Promise<TurnOnResult> {
  if (siteId === PUBLIC_DEMO_SITE_ID) return { ok: false, error: DEMO_READ_ONLY };
  const workspace = await getCurrentWorkspace();
  if (workspace.role === "viewer") return { ok: false, error: "Viewers cannot change site settings." };
  const site = await sites().get(workspace.id, siteId);
  if (!site) return { ok: false, error: siteErrorMessage("not_found") };
  if (site.mode === "product") return { ok: true };
  const r = await sites().update(workspace.id, siteId, { name: site.name, mode: "product", allowedOrigins: site.allowedOrigins.join("\n"), timezone: site.timezone });
  if (!r.ok) return { ok: false, error: siteErrorMessage(r.error, r.detail) };
  revalidatePath(`/dashboard/${siteId}`, "layout");
  return { ok: true };
}
