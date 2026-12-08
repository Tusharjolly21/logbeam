"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getGoalStore } from "@/lib/goals";
import { getLaunchStore } from "@/lib/launches";
import { parseLaunchInput } from "@/lib/launches/validate";
import { editableSite } from "@/lib/site-access";
import { getSiteForPage } from "@/lib/sites";

export interface LaunchFormState {
  error?: string;
}

/** A recap link secret: 32 random bytes, so it cannot be guessed. */
const newRecapToken = () => randomBytes(32).toString("base64url");

/** Starts (or schedules) a launch and opens its room. Owners, admins and members only. */
export async function createLaunch(_prev: LaunchFormState, form: FormData): Promise<LaunchFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const { site } = await getSiteForPage(access.siteId);
  const input = parseLaunchInput(Object.fromEntries(form), site.timezone);
  if (!input.ok) return { error: input.error };
  // Only a goal of this site can count sign-ups.
  const goals = await getGoalStore().list(site.id);
  const goalId = goals.some((g) => g.id === input.value.goalId) ? input.value.goalId : null;
  const launch = await getLaunchStore().add(site.id, { ...input.value, goalId });
  if (!launch) return { error: "This site has as many launches as it can keep. Delete an old one first." };
  revalidatePath(`/dashboard/${site.id}/launch`);
  redirect(`/dashboard/${site.id}/launch/${launch.id}`);
}

async function target(form: FormData): Promise<{ siteId: string; id: string } | null> {
  const access = await editableSite(form.get("siteId"));
  const id = form.get("id");
  return access.ok && typeof id === "string" && id ? { siteId: access.siteId, id } : null;
}

/** Ends a live launch now: the room and the recap stop counting at this moment. */
export async function endLaunch(form: FormData): Promise<void> {
  const t = await target(form);
  if (!t) return;
  await getLaunchStore().end(t.siteId, t.id, new Date());
  revalidatePath(`/dashboard/${t.siteId}/launch`, "layout");
}

/** Turns the public recap link on (a new secret each time) or off. */
export async function setRecapShared(form: FormData): Promise<void> {
  const t = await target(form);
  if (!t) return;
  await getLaunchStore().setShareToken(t.siteId, t.id, form.get("shared") === "1" ? newRecapToken() : null);
  revalidatePath(`/dashboard/${t.siteId}/launch/${t.id}`);
}

export async function deleteLaunch(form: FormData): Promise<void> {
  const t = await target(form);
  if (!t) return;
  await getLaunchStore().remove(t.siteId, t.id);
  revalidatePath(`/dashboard/${t.siteId}/launch`);
  redirect(`/dashboard/${t.siteId}/launch`);
}
