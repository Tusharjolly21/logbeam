"use server";

import { redirect } from "next/navigation";
import { isTokenShaped, reportStore } from "@/lib/reports";

/** The unsubscribe page's buttons. `scope` "all" stops every report of the person the token belongs to. */
export async function unsubscribe(form: FormData): Promise<void> {
  const token = form.get("token");
  const all = form.get("scope") === "all";
  if (!isTokenShaped(token)) redirect("/unsubscribe");
  const store = reportStore();
  const sub = await store.findByToken(token);
  if (sub) {
    if (all) await store.removeAllForUser(sub.userId);
    else await store.removeByToken(token);
  }
  redirect(`/unsubscribe?done=${all ? "all" : (sub?.frequency ?? "one")}`);
}
