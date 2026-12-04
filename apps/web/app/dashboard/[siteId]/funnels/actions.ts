"use server";

import { revalidatePath } from "next/cache";
import { getFunnelStore, MAX_FUNNELS_PER_SITE } from "@/lib/funnels";
import { parseFunnelInput } from "@/lib/funnels/validate";
import { getGoalStore } from "@/lib/goals";
import { editableSite } from "@/lib/site-access";

export interface FunnelFormState {
  error?: string;
  /** Id of the funnel just created, so the page can show it. */
  createdId?: string;
}

export async function createFunnel(_prev: FunnelFormState, form: FormData): Promise<FunnelFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const goals = await getGoalStore().list(access.siteId);
  const input = parseFunnelInput({ name: form.get("name"), goalIds: form.getAll("step") }, goals);
  if (!input.ok) return { error: input.error };
  const result = await getFunnelStore().create(access.siteId, input.value);
  if (!result.ok) {
    return {
      error: result.error === "duplicate" ? "A funnel with this name already exists." : `A site can have at most ${MAX_FUNNELS_PER_SITE} funnels. Delete one first.`,
    };
  }
  revalidatePath(`/dashboard/${access.siteId}/funnels`);
  return { createdId: result.funnel.id };
}

export async function deleteFunnel(form: FormData): Promise<void> {
  const access = await editableSite(form.get("siteId"));
  const id = form.get("id");
  if (!access.ok || typeof id !== "string" || !id) return;
  await getFunnelStore().delete(access.siteId, id);
  revalidatePath(`/dashboard/${access.siteId}/funnels`);
}
