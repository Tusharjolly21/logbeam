"use server";

import { redirect } from "next/navigation";
import { alertRecipients, isRecipientToken } from "@/lib/alert-emails";

/** The confirmation page's buttons: "Confirm alerts", or "No, don't send me these". */
export async function answerConfirmation(form: FormData): Promise<void> {
  const token = form.get("token");
  if (!isRecipientToken(token)) redirect("/alert-emails/confirm");
  const result = form.get("answer") === "no" ? await alertRecipients().decline(token) : await alertRecipients().confirm(token);
  redirect(`/alert-emails/confirm?token=${encodeURIComponent(token)}&done=${result.state}`);
}

/** The stop page's button. */
export async function stopAlerts(form: FormData): Promise<void> {
  const token = form.get("token");
  if (!isRecipientToken(token)) redirect("/alert-emails/stop");
  await alertRecipients().stop(token);
  redirect(`/alert-emails/stop?token=${encodeURIComponent(token)}&done=1`);
}
