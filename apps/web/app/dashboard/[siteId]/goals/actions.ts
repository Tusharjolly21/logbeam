"use server";

import { revalidatePath } from "next/cache";
import { getGoalStore, MAX_GOALS_PER_SITE } from "@/lib/goals";
import { parseGoalInput } from "@/lib/goals/validate";
import { editableSite } from "@/lib/site-access";

export interface GoalFormState {
  error?: string;
  /** Bumped on every success so the form can reset itself. */
  saved?: number;
}

export async function createGoal(prev: GoalFormState, form: FormData): Promise<GoalFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const input = parseGoalInput({ kind: form.get("kind"), match: form.get("match"), name: form.get("name") });
  if (!input.ok) return { error: input.error };
  const result = await getGoalStore().create(access.siteId, input.value);
  if (!result.ok) {
    return {
      error: result.error === "duplicate" ? "A goal for this already exists." : `A site can have at most ${MAX_GOALS_PER_SITE} goals. Delete one first.`,
    };
  }
  revalidatePath(`/dashboard/${access.siteId}/goals`);
  return { saved: (prev.saved ?? 0) + 1 };
}

export async function deleteGoal(form: FormData): Promise<void> {
  const access = await editableSite(form.get("siteId"));
  const id = form.get("id");
  if (!access.ok || typeof id !== "string" || !id) return;
  await getGoalStore().delete(access.siteId, id);
  revalidatePath(`/dashboard/${access.siteId}/goals`);
}
