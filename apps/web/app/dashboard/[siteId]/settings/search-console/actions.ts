"use server";

import { revalidatePath } from "next/cache";
import { searchConsole } from "@/lib/search-console";
import { editableSite } from "@/lib/site-access";

export interface PropertyFormState {
  error?: string;
  /** Bumped on each success, so the picker can close. */
  saved?: number;
}

const settingsPath = (siteId: string) => `/dashboard/${siteId}/settings/search-console`;

/** Uses the chosen Search Console property for the site, if the connected Google account can read it. */
export async function chooseProperty(_prev: PropertyFormState, form: FormData): Promise<PropertyFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const property = form.get("property");
  if (typeof property !== "string" || !property) return { error: "Pick a property." };
  const r = await searchConsole().choose(access.siteId, property);
  if (!r.ok) return { error: r.error };
  revalidatePath(settingsPath(access.siteId));
  return { saved: Date.now() };
}

/** Disconnects the site and asks Google to forget LogBeam's access. Search Console itself is untouched. */
export async function disconnectSearchConsole(form: FormData): Promise<void> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return;
  await searchConsole().disconnect(access.siteId);
  revalidatePath(settingsPath(access.siteId));
}
