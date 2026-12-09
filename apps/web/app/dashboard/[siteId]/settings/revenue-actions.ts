"use server";

import { revalidatePath } from "next/cache";
import { editableSite } from "@/lib/site-access";
import { getCurrentWorkspace } from "@/lib/auth";
import { revenueKeys } from "@/lib/revenue-keys";

export interface RevenueKeyState {
  error?: string;
  /** The new key. Only ever in the answer to the request that made it. */
  key?: string;
  revoked?: boolean;
}

export async function rotateRevenueKey(_prev: RevenueKeyState, form: FormData): Promise<RevenueKeyState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const workspace = await getCurrentWorkspace();
  const r = await revenueKeys().rotate(workspace.id, access.siteId);
  if (!r.ok) return { error: "Site not found." };
  revalidatePath(`/dashboard/${access.siteId}/settings/revenue`);
  return { key: r.value.key };
}

export async function revokeRevenueKey(_prev: RevenueKeyState, form: FormData): Promise<RevenueKeyState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const workspace = await getCurrentWorkspace();
  const r = await revenueKeys().revoke(workspace.id, access.siteId);
  if (!r.ok) return { error: "Site not found." };
  revalidatePath(`/dashboard/${access.siteId}/settings/revenue`);
  return { revoked: true };
}
