"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { clientIp } from "@/lib/auth-core";
import { WAITLIST_MODE } from "@/lib/marketing/launch";
import { TURNSTILE_FIELD, turnstileConfig, turnstileMessage, verifyTurnstile } from "@/lib/turnstile";
import { joinErrorMessage, sendWelcome, waitlist } from "@/lib/waitlist";

export interface WaitlistFormState {
  error?: string;
  /** Echoed back so the field keeps what was typed after React resets the form. */
  email?: string;
  /** Set once the address is on the list (new or not: the answer is the same). */
  joined?: boolean;
}

export async function joinWaitlist(_prev: WaitlistFormState, form: FormData): Promise<WaitlistFormState> {
  const typed = String(form.get("email") ?? "").trim().slice(0, 320);
  if (!WAITLIST_MODE) return { error: "The waitlist is closed: you can sign up now.", email: typed };
  const ip = clientIp(await headers());
  const turnstile = turnstileConfig();
  if (turnstile) {
    const check = await verifyTurnstile(String(form.get(TURNSTILE_FIELD) ?? ""), ip, turnstile.secretKey);
    if (!check.ok) return { error: turnstileMessage(check.reason), email: typed };
  }
  const result = await waitlist().join({ email: form.get("email"), source: form.get("source"), ip });
  if (!result.ok) return { error: joinErrorMessage(result.error), email: result.email };
  const welcome = result.welcome;
  if (welcome) after(() => sendWelcome(result.email, welcome.leaveToken));
  return { joined: true, email: result.email };
}

export interface LeaveFormState {
  done?: boolean;
  error?: string;
}

export async function leaveWaitlist(_prev: LeaveFormState, form: FormData): Promise<LeaveFormState> {
  const left = await waitlist().leave(form.get("token"));
  return left ? { done: true } : { error: "This link was already used, or it is not a waitlist link. Nothing was changed." };
}
