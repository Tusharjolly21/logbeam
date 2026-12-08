"use server";

import { deleteSubject, parseSubject, privacyStore, type DeleteCounts } from "@/lib/privacy";
import { editableSite } from "@/lib/site-access";

export interface PrivacyDeleteState {
  error?: string;
  deleted?: DeleteCounts;
}

/**
 * Deletes everything stored about one person (kind "user", your own user id) or one anonymous visitor
 * (kind "visitor") on a site, for a deletion request. Owners and admins; `confirm` must repeat the id.
 * Rows go in the background within minutes. Access tokens can never do this.
 */
export async function deleteSubjectData(_prev: PrivacyDeleteState, form: FormData): Promise<PrivacyDeleteState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const subject = parseSubject(form.get("kind"), form.get("id"));
  if (!subject) return { error: "Enter a user id or an anonymous id, up to 128 characters." };
  if (String(form.get("confirm") ?? "").trim() !== subject.id) return { error: "Type the id again to confirm." };
  try {
    return { deleted: await deleteSubject(privacyStore(), access.siteId, subject) };
  } catch (err) {
    console.error("[privacy] delete failed", { siteId: access.siteId, kind: subject.kind, error: String(err) });
    return { error: "LogBeam could not delete this data right now. Try again in a moment." };
  }
}
