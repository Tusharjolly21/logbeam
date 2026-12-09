"use server";

import { hashPassword } from "@logbeam/auth";
import { revalidatePath } from "next/cache";
import { getCurrentWorkspace } from "@/lib/auth";
import { shareLinks } from "@/lib/share-links";
import { sharePasswordError } from "@/lib/share-access";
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
  revalidatePath(`/dashboard/${access.siteId}/settings/sharing`);
  return {};
}

export const enableShare = async (_prev: ShareState, form: FormData) => run(form, "enable");
export const regenerateShare = async (_prev: ShareState, form: FormData) => run(form, "regenerate");
export const disableShare = async (_prev: ShareState, form: FormData) => run(form, "disable");

export interface ShareOptionsState {
  error?: string;
  /** Bumped on every save, so the form can show "Saved". */
  saved?: number;
}

/** Saves which cards the public page shows and whether other sites may embed it. */
export async function saveShareOptions(prev: ShareOptionsState, form: FormData): Promise<ShareOptionsState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const workspace = await getCurrentWorkspace();
  const r = await shareLinks().configure(workspace.id, access.siteId, { cards: form.getAll("cards"), embed: form.get("embed") === "on" });
  if (!r.ok) return { error: r.error === "no_cards" ? "Keep at least one card on the page." : "Turn the public link on first." };
  revalidatePath(`/dashboard/${access.siteId}/settings/sharing`);
  return { saved: (prev.saved ?? 0) + 1 };
}

/** Sets a new password on the public link, or removes it when the form says so. Turning one on turns embedding off. */
export async function saveSharePassword(prev: ShareOptionsState, form: FormData): Promise<ShareOptionsState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const workspace = await getCurrentWorkspace();
  let passwordHash: string | null = null;
  if (form.get("remove") !== "1") {
    const password = String(form.get("password") ?? "");
    const problem = sharePasswordError(password);
    if (problem) return { error: problem };
    passwordHash = await hashPassword(password);
  }
  const r = await shareLinks().configure(workspace.id, access.siteId, { passwordHash });
  if (!r.ok) return { error: "Turn the public link on first." };
  revalidatePath(`/dashboard/${access.siteId}/settings/sharing`);
  return { saved: (prev.saved ?? 0) + 1 };
}
