"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentWorkspace } from "@/lib/auth";
import { siteErrorMessage } from "@/lib/sites-core";
import { siteLimit } from "@/lib/billing";
import { sites } from "@/lib/sites";
import { eventPurger } from "@/lib/retention";
import { deleteSiteWithEvents } from "@/lib/retention/delete-site";
import { installPath } from "@/lib/install/paths";

export interface SiteFormState {
  error?: string;
  saved?: boolean;
  values?: Record<string, string>;
}

const str = (form: FormData, k: string) => String(form.get(k) ?? "");

export async function createSite(_prev: SiteFormState, form: FormData): Promise<SiteFormState> {
  const workspace = await getCurrentWorkspace();
  if (workspace.role === "viewer") return { error: "Viewers cannot add sites." };
  const values = { domain: str(form, "domain"), name: str(form, "name"), mode: str(form, "mode") || "private", timezone: str(form, "timezone") };
  const r = await sites().create(workspace.id, values, { maxSites: await siteLimit(workspace.id) });
  if (!r.ok) return { error: siteErrorMessage(r.error, r.detail), values };
  redirect(installPath(r.value.id));
}

export async function updateSite(_prev: SiteFormState, form: FormData): Promise<SiteFormState> {
  const workspace = await getCurrentWorkspace();
  if (workspace.role === "viewer") return { error: "Viewers cannot change site settings." };
  const siteId = str(form, "siteId");
  const values = { name: str(form, "name"), mode: str(form, "mode"), allowedOrigins: str(form, "allowedOrigins"), timezone: str(form, "timezone") };
  const r = await sites().update(workspace.id, siteId, values);
  if (!r.ok) return { error: siteErrorMessage(r.error, r.detail), values };
  revalidatePath(`/dashboard/${siteId}`, "layout");
  return { saved: true, values };
}

/** The one-click "use my time zone": changes the site's zone and nothing else. */
export async function setSiteTimeZone(siteId: string, timezone: string): Promise<{ ok: boolean; error?: string }> {
  const workspace = await getCurrentWorkspace();
  if (workspace.role === "viewer") return { ok: false, error: "Viewers cannot change site settings." };
  const r = await sites().setTimeZone(workspace.id, siteId, timezone);
  if (!r.ok) return { ok: false, error: siteErrorMessage(r.error, r.detail) };
  revalidatePath(`/dashboard/${siteId}`, "layout");
  return { ok: true };
}

export async function deleteSite(_prev: SiteFormState, form: FormData): Promise<SiteFormState> {
  const workspace = await getCurrentWorkspace();
  if (workspace.role !== "owner" && workspace.role !== "admin") return { error: "Only owners and admins can delete sites." };
  const siteId = str(form, "siteId");
  const site = await sites().get(workspace.id, siteId);
  if (!site) return { error: siteErrorMessage("not_found") };
  if (str(form, "confirm").trim().toLowerCase() !== site.domain) return { error: `Type ${site.domain} to confirm.` };
  await deleteSiteWithEvents({ remove: sites().remove, purger: eventPurger() }, workspace.id, siteId);
  redirect("/dashboard");
}
