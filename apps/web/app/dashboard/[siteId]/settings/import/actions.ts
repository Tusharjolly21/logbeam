"use server";

import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/auth";
import { imports } from "@/lib/imports";
import { editableSite } from "@/lib/site-access";

export type StartImportResult = { ok: true; importId: string; url: string; token: string } | { ok: false; error: string };

const START_ERRORS = {
  unknown_source: "Choose where the file comes from.",
  busy: "Another import of this site is still running. Wait for it to finish, then upload the next file.",
} as const;

/** Creates the import and a one-hour upload token. The browser then sends the file straight to importd. */
export async function startImport(siteId: string, source: string): Promise<StartImportResult> {
  const access = await editableSite(siteId);
  if (!access.ok) return { ok: false, error: access.error };
  const service = imports();
  if (!service) return { ok: false, error: "Imports are not set up on this server." };
  const user = await currentUser();
  const r = await service.start(access.siteId, source, user?.id ?? null);
  if (!r.ok) return { ok: false, error: START_ERRORS[r.error] };
  revalidatePath(`/dashboard/${access.siteId}/settings/import`);
  return { ok: true, importId: r.upload.importId, url: r.upload.url, token: r.upload.token };
}

export interface UndoImportState {
  error?: string;
  done?: boolean;
}

const UNDO_ERRORS = {
  not_found: "That import is gone already.",
  still_running: "This import is still running. Remove it once it has finished.",
} as const;

export async function undoImport(_prev: UndoImportState, form: FormData): Promise<UndoImportState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const service = imports();
  const id = form.get("importId");
  if (!service || typeof id !== "string") return { error: UNDO_ERRORS.not_found };
  try {
    const r = await service.undo(access.siteId, id);
    if (!r.ok) return { error: UNDO_ERRORS[r.error] };
  } catch (err) {
    console.error("import undo failed", err);
    return { error: "The events could not be removed right now. Please try again in a minute." };
  }
  revalidatePath(`/dashboard/${access.siteId}/settings/import`);
  return { done: true };
}
