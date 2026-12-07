"use server";

import { revalidatePath } from "next/cache";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { isReportFrequency, reportStore } from "@/lib/reports";
import { siteStore } from "@/lib/sites";

export type ToggleResult = { ok: true } | { ok: false; error: string };

/** Turns one of the signed-in person's own reports on or off, for a site of their current workspace. */
export async function setReport(siteId: string, frequency: string, on: boolean): Promise<ToggleResult> {
  const user = await requireUser();
  const workspace = await getCurrentWorkspace();
  if (!isReportFrequency(frequency) || typeof on !== "boolean") return { ok: false, error: "That is not a report LogBeam sends." };
  if (!(await siteStore().get(workspace.id, String(siteId)))) return { ok: false, error: "That website is not in this workspace any more. Reload the page." };
  try {
    await reportStore().set(user.id, siteId, frequency, on);
  } catch (err) {
    console.error("[email-reports] could not save a report setting", err);
    return { ok: false, error: "Could not save that. Try again in a moment." };
  }
  revalidatePath("/settings/notifications");
  return { ok: true };
}
