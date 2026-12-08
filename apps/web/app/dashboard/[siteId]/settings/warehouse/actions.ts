"use server";

import { revalidatePath } from "next/cache";
import { editableSite } from "@/lib/site-access";
import { siteWarehouse } from "@/lib/warehouse";
import { exportFormError } from "@/lib/warehouse/view";

export interface ExportFormState {
  error?: string;
  /** Bumped on each success, so the form can close. */
  saved?: number;
}

const FIELDS = ["provider", "account_id", "region", "bucket", "prefix", "format", "access_key_id", "secret_access_key"] as const;

/** Sets up or replaces the site's export after a check write with the keys. Owners and admins. */
export async function saveExport(_prev: ExportFormState, form: FormData): Promise<ExportFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const body: Record<string, unknown> = {};
  for (const f of FIELDS) {
    const v = form.get(f);
    if (typeof v === "string") body[f] = v;
  }
  const r = await siteWarehouse().setUp(access.siteId, body);
  if (!r.ok) return { error: r.reason === "input" ? exportFormError(r.error) : r.error };
  revalidatePath(`/dashboard/${access.siteId}/settings/warehouse`);
  return { saved: Date.now() };
}

/** Stops the export. Owners and admins; files already written stay in the bucket. */
export async function stopExport(_prev: ExportFormState, form: FormData): Promise<ExportFormState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  await siteWarehouse().remove(access.siteId);
  revalidatePath(`/dashboard/${access.siteId}/settings/warehouse`);
  return {};
}
