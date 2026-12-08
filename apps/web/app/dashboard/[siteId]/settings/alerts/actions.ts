"use server";

import { revalidatePath } from "next/cache";
import { siteAlerts } from "@/lib/alerts";
import { parseAlertInput } from "@/lib/alerts/validate";
import { alertFormError } from "@/lib/alerts/view";
import { editableSite } from "@/lib/site-access";

export interface AlertFormState {
  error?: string;
  /** Bumped on each success, so the form can reset. */
  added?: number;
  /** A new webhook alert's signing secret: shown once, never stored in the clear. */
  signingSecret?: string;
}

/** Adds one traffic alert. Owners and admins; Slack and webhook URLs are sealed and only their host is shown again. */
export async function addAlert(_prev: AlertFormState, form: FormData): Promise<AlertFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const channel = form.get("channel");
  const raw = String(form.get("threshold") ?? "").replace(/[,\s]/g, "");
  const parsed = parseAlertInput({
    kind: form.get("kind"),
    threshold: /^\d+$/.test(raw) ? Number(raw) : NaN,
    channel,
    ...(channel === "email" ? {} : { target: String(form.get("target") ?? "").trim() }),
  });
  if (!parsed.ok) return { error: alertFormError(parsed.error) };
  const created = await siteAlerts().add(access.siteId, parsed.value);
  if (!created.ok) return { error: created.error };
  revalidatePath(`/dashboard/${access.siteId}/settings/alerts`);
  return { added: Date.now(), ...(created.signingSecret ? { signingSecret: created.signingSecret } : {}) };
}

/** Removes one alert of this site. Only here: access tokens never delete. */
export async function removeAlert(_prev: AlertFormState, form: FormData): Promise<AlertFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const id = form.get("id");
  if (typeof id !== "string" || !(await siteAlerts().remove(access.siteId, id))) return { error: "That alert is already gone." };
  revalidatePath(`/dashboard/${access.siteId}/settings/alerts`);
  return {};
}
