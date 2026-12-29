"use server";

import { MAX_EXCLUSIONS_PER_SITE, parseExclusion } from "@logbeam/sites";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { clientIp } from "@/lib/auth-core";
import { getExclusionStore } from "@/lib/exclusions";
import { exclusionErrorSentence } from "@/lib/exclusions-view";
import { leaveOutOwnVisits, noteOwnNetwork } from "@/lib/own-visits";
import { editableSite } from "@/lib/site-access";

export interface ExclusionState {
  error?: string;
  /** Bumped on each success, so the form can clear its field. */
  added?: number;
}

/** Adds one rule. Owners and admins; the value is normalized (an IP range to its network, a country to upper case). */
export async function addExclusion(_prev: ExclusionState, form: FormData): Promise<ExclusionState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const parsed = parseExclusion(form.get("kind"), form.get("value"));
  if (!parsed.ok) return { error: exclusionErrorSentence(parsed.error) };
  const r = await getExclusionStore().add(access.siteId, parsed.value);
  if (!r.ok) return { error: r.error === "duplicate" ? "That rule is already on the list." : `A site can have up to ${MAX_EXCLUSIONS_PER_SITE} rules.` };
  revalidatePath(`/dashboard/${access.siteId}/settings/exclusions`);
  return { added: Date.now() };
}

/** Removes one rule of this site. The collector stops applying it within two minutes. */
export async function removeExclusion(_prev: ExclusionState, form: FormData): Promise<ExclusionState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const id = form.get("id");
  if (typeof id !== "string" || !(await getExclusionStore().remove(access.siteId, id))) return { error: "That rule is already gone." };
  revalidatePath(`/dashboard/${access.siteId}/settings/exclusions`);
  return {};
}

/**
 * "Your own visits": leaves out where the person clicking is now, read from the request rather than the form. On IPv6
 * that is their whole network, replacing single addresses inside it that stopped matching as the address changed.
 */
export async function leaveOutOwn(_prev: ExclusionState, form: FormData): Promise<ExclusionState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const r = await leaveOutOwnVisits(getExclusionStore(), access.siteId, clientIp(await headers()));
  if (!r.ok) return { error: r.error };
  revalidatePath(`/dashboard/${access.siteId}/settings/exclusions`);
  return { added: Date.now() };
}

/**
 * The "Leave out your team automatically" switch. On, the network of every team member using LogBeam is kept left out
 * (POST /api/own-network renews it while the dashboard is open); the network of the person switching it on is added at
 * once. Off removes the automatic rules; rules a person added stay.
 */
export async function setAutoOwn(siteId: string, on: boolean): Promise<ExclusionState> {
  const access = await editableSite(siteId);
  if (!access.ok) return { error: access.error };
  const store = getExclusionStore();
  await store.setAuto(access.siteId, on);
  if (on) await noteOwnNetwork(store, [access.siteId], clientIp(await headers()));
  revalidatePath(`/dashboard/${access.siteId}/settings/exclusions`);
  return { added: Date.now() };
}
