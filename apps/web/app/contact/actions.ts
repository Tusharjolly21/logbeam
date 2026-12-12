"use server";

import { headers } from "next/headers";
import { clientIp } from "@/lib/auth-core";
import { contact } from "@/lib/contact";
import { HONEYPOT_FIELD } from "@/lib/contact/core";
import { TURNSTILE_FIELD, turnstileConfig, turnstileMessage, verifyTurnstile } from "@/lib/turnstile";

export interface ContactFormState {
  sent?: boolean;
  error?: string;
  /** Which field the error is about, so the form can point at it. */
  field?: "email" | "message";
  /** What was typed, echoed back so nothing is lost when React resets the form after an error. */
  values?: { name: string; email: string; topic: string; message: string };
}

const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").slice(0, max);

export async function sendContact(_prev: ContactFormState, form: FormData): Promise<ContactFormState> {
  const values = { name: text(form, "name", 200), email: text(form, "email", 320), topic: text(form, "topic", 20), message: text(form, "message", 6000) };
  const ip = clientIp(await headers());
  const turnstile = turnstileConfig();
  if (turnstile) {
    const check = await verifyTurnstile(String(form.get(TURNSTILE_FIELD) ?? ""), ip, turnstile.secretKey);
    if (!check.ok) return { error: turnstileMessage(check.reason), values };
  }
  const result = await contact().send({ ...values, honeypot: form.get(HONEYPOT_FIELD), startedAt: form.get("started"), ip });
  if (result.ok) return { sent: true, values: { ...values, message: "" } };
  return { error: result.message, field: result.error === "invalid" ? result.field : undefined, values };
}
