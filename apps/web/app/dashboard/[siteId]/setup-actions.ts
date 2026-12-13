"use server";

import { revalidatePath } from "next/cache";
import { getCurrentWorkspace } from "@/lib/auth";
import { DEMO_READ_ONLY, PUBLIC_DEMO_SITE_ID } from "@/lib/demo/public-demo";
import { sites } from "@/lib/sites";
import { siteErrorMessage } from "@/lib/sites-core";
import type { SiteMode } from "@/lib/site-mode";

export type TurnOnResult = { ok: true } | { ok: false; error: string };

/**
 * The mode row on the setup pages: switches the site between Private mode (nothing kept in the browser) and Product
 * mode (a random id kept in the browser, which signed-in users and payments need). Everything else stays as it is.
 * A tag still set for the other mode never loses visits (the collector counts both shapes), so this is safe to flip.
 */
export async function setSiteMode(siteId: string, mode: SiteMode): Promise<TurnOnResult> {
  if (siteId === PUBLIC_DEMO_SITE_ID) return { ok: false, error: DEMO_READ_ONLY };
  if (mode !== "private" && mode !== "product") return { ok: false, error: "Unknown mode." };
  const workspace = await getCurrentWorkspace();
  if (workspace.role === "viewer") return { ok: false, error: "Viewers cannot change site settings." };
  const site = await sites().get(workspace.id, siteId);
  if (!site) return { ok: false, error: siteErrorMessage("not_found") };
  if (site.mode === mode) return { ok: true };
  const r = await sites().update(workspace.id, siteId, { name: site.name, mode, allowedOrigins: site.allowedOrigins.join("\n"), timezone: site.timezone });
  if (!r.ok) return { ok: false, error: siteErrorMessage(r.error, r.detail) };
  revalidatePath(`/dashboard/${siteId}`, "layout");
  return { ok: true };
}

/**
 * The "Turn on" button on People, Revenue and the setup picker: switches the site to Product mode, which linking
 * visits to signed-in users and payments needs.
 */
export async function turnOnVisitorIds(siteId: string): Promise<TurnOnResult> {
  return setSiteMode(siteId, "product");
}
