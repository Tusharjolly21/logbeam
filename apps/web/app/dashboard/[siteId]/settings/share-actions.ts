"use server";

import { revalidatePath } from "next/cache";
import { getCurrentWorkspace } from "@/lib/auth";
import { shareLinks } from "@/lib/share-links";
import { editableSite } from "@/lib/site-access";

export interface ShareState {
  error?: string;
}

async function run(form: FormData, action: "enable" | "regenerate" | "disable"): Promise<ShareState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const workspace = await getCurrentWorkspace();
  const r = await shareLinks()[action](workspace.id, access.siteId);
  if (!r.ok) return { error: "Site not found." };
  revalidatePath(`/dashboard/${access.siteId}/settings`);
  return {};
}

export const enableShare = async (_prev: ShareState, form: FormData) => run(form, "enable");
export const regenerateShare = async (_prev: ShareState, form: FormData) => run(form, "regenerate");
export const disableShare = async (_prev: ShareState, form: FormData) => run(form, "disable");
