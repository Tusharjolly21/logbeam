"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

/**
 * Confirms an address from the button on the link's page. A plain visit to the link only confirms it in a
 * browser that is signed in: mail scanners open links without anyone's session, and must not be able to
 * confirm an address on their own.
 */
export async function confirmEmail(form: FormData): Promise<void> {
  const token = String(form.get("token") ?? "");
  const r = token ? await auth().service.verifyEmail(token) : { ok: false as const };
  redirect(r.ok ? "/verify-email?confirmed=1" : "/verify-email?expired=1");
}
