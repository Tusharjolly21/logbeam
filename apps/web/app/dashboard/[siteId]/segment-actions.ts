"use server";

import { revalidatePath } from "next/cache";
import { getSegmentStore } from "@/lib/segments";
import { parseSegmentInput, SEGMENT_LIMIT_ERROR, SEGMENT_NAME_TAKEN_ERROR } from "@/lib/segments/query";
import { editableSite } from "@/lib/site-access";

export interface SegmentFormState {
  error?: string;
  /** Bumped on every success so the form can reset itself. */
  saved?: number;
}

/** Saves the page's filters (sent as their query string) under a name. Owners, admins and members only. */
export async function createSegment(prev: SegmentFormState, form: FormData): Promise<SegmentFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const input = parseSegmentInput({
    name: form.get("name"),
    filters: form.get("filters"),
  });
  if (!input.ok) return { error: input.error };
  const result = await getSegmentStore().add(access.siteId, input.value);
  if (!result.ok)
    return {
      error: result.error === "name_taken" ? SEGMENT_NAME_TAKEN_ERROR : SEGMENT_LIMIT_ERROR,
    };
  revalidatePath(`/dashboard/${access.siteId}`);
  return { saved: (prev.saved ?? 0) + 1 };
}

export async function deleteSegment(form: FormData): Promise<void> {
  const access = await editableSite(form.get("siteId"));
  const id = form.get("id");
  if (!access.ok || typeof id !== "string" || !id) return;
  await getSegmentStore().delete(access.siteId, id);
  revalidatePath(`/dashboard/${access.siteId}`);
}
