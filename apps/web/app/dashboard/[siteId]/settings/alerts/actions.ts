"use server";

import { revalidatePath } from "next/cache";
import { addErrorMessage, alertRecipients, resendErrorMessage, sendConfirmation } from "@/lib/alert-emails";
import { siteAlerts } from "@/lib/alerts";
import { parseAlertInput } from "@/lib/alerts/validate";
import { alertFormError } from "@/lib/alerts/view";
import { auth, currentUser } from "@/lib/auth";
import { editableSite } from "@/lib/site-access";
import { siteStore } from "@/lib/sites";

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

export interface RecipientFormState {
  error?: string;
  /** Shown after a confirmation email went out (or could not). */
  notice?: string;
  /** Bumped on each success, so the form can reset. */
  added?: number;
}

/** Adds an extra address and emails it a confirmation link. Owners, admins and members, like alerts. */
export async function addRecipient(_prev: RecipientFormState, form: FormData): Promise<RecipientFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const site = await siteStore().getById(access.siteId);
  if (!site) return { error: "Site not found." };
  const [user, admins] = await Promise.all([currentUser(), auth().store.listWorkspaceAdmins(site.workspaceId)]);
  const result = await alertRecipients().add({ siteId: site.id, email: form.get("email"), addedBy: user?.id ?? null, adminEmails: admins.map((a) => a.email) });
  if (!result.ok) return { error: addErrorMessage(result.error) };
  const sent = await sendConfirmation(result.send, site, user ? whoIs(user) : null);
  revalidatePath(`/dashboard/${site.id}/settings/alerts`);
  return {
    added: Date.now(),
    notice: sent ? `We emailed ${result.send.recipient.email} a link to confirm.` : `Added, but the email could not be sent. Try "Send link again" in a few minutes.`,
  };
}

/** A new confirmation link for an address that has not confirmed yet. */
export async function resendRecipient(_prev: RecipientFormState, form: FormData): Promise<RecipientFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const id = form.get("id");
  const site = await siteStore().getById(access.siteId);
  if (typeof id !== "string" || !site) return { error: "That address is already gone." };
  const result = await alertRecipients().resend(site.id, id);
  if (!result.ok) return { error: resendErrorMessage(result.error) };
  const user = await currentUser();
  const sent = await sendConfirmation(result.send, site, user ? whoIs(user) : null);
  revalidatePath(`/dashboard/${site.id}/settings/alerts`);
  return sent ? { notice: "New link sent." } : { error: "The email could not be sent. Try again in a few minutes." };
}

/** Removes an extra address of this site. It gets nothing more. */
export async function removeRecipient(_prev: RecipientFormState, form: FormData): Promise<RecipientFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const id = form.get("id");
  if (typeof id !== "string" || !(await alertRecipients().remove(access.siteId, id))) return { error: "That address is already gone." };
  revalidatePath(`/dashboard/${access.siteId}/settings/alerts`);
  return {};
}

/** How the confirmation email names the person who added an address: "Ana Silva (ana@acme.com)". */
function whoIs(user: { email: string; name?: string | null }): string {
  return user.name?.trim() ? `${user.name.trim()} (${user.email})` : user.email;
}
