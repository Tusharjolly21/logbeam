"use server";

import { revalidatePath } from "next/cache";
import { getNoteStore } from "@/lib/notes";
import { NOTE_LIMIT_ERROR, parseNoteInput } from "@/lib/notes/validate";
import { editableSite } from "@/lib/site-access";

export interface NoteFormState {
  error?: string;
  /** Bumped on every success so the form can reset itself. */
  saved?: number;
}

export async function createNote(prev: NoteFormState, form: FormData): Promise<NoteFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const input = parseNoteInput({ day: form.get("day"), text: form.get("text") });
  if (!input.ok) return { error: input.error };
  const result = await getNoteStore().add(access.siteId, input.value);
  if (!result.ok) return { error: NOTE_LIMIT_ERROR };
  revalidatePath(`/dashboard/${access.siteId}`);
  return { saved: (prev.saved ?? 0) + 1 };
}

export async function deleteNote(form: FormData): Promise<void> {
  const access = await editableSite(form.get("siteId"));
  const id = form.get("id");
  if (!access.ok || typeof id !== "string" || !id) return;
  await getNoteStore().delete(access.siteId, id);
  revalidatePath(`/dashboard/${access.siteId}`);
}
