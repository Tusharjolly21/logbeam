"use server";

import { redirect } from "next/navigation";
import { confirmEmailFirst, currentSession } from "@/lib/auth";
import { oauth } from "@/lib/oauth";
import { APPROVE_ERRORS } from "@/lib/oauth-core";
import { pickParams } from "./params";

export interface DecideState {
  error?: string;
}

/**
 * The consent form posts the original request back; it is checked again here, so nothing on the page is
 * trusted. Allow creates the connection and sends the browser to the app with a code; Cancel tells the
 * app the user said no.
 */
export async function decide(_prev: DecideState, form: FormData): Promise<DecideState> {
  const session = await currentSession();
  if (!session) return { error: "Your session ended. Reload the page and log in again." };
  confirmEmailFirst(session.user);
  const service = oauth();
  const check = await service.checkAuthorize(pickParams((k) => form.get(k)));
  if (!check.ok) {
    if ("redirect" in check) redirect(check.redirect);
    return { error: check.show };
  }
  if (form.get("decision") !== "allow") redirect(service.deny(check.request));
  const access = form.get("access") === "write" ? "write" : "read";
  const siteIds = form.getAll("site").filter((v): v is string => typeof v === "string");
  const r = await service.approve(check.request, { workspaceId: session.workspace.id, userId: session.user.id, siteIds, access });
  if (!r.ok) return { error: APPROVE_ERRORS[r.error] };
  redirect(r.redirect);
}
