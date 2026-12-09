"use client";

import { useActionState } from "react";
import { resendVerification, type ResendVerificationState } from "@/app/login/actions";
import { MailIcon } from "./icons";

/** "Send it again" on the confirm-email page. The service allows a few emails an hour per address. */
export function ResendVerification({ email }: { email: string }) {
  const [state, action, pending] = useActionState<ResendVerificationState>(resendVerification, {});
  return (
    <form action={action} className="space-y-3">
      <button type="submit" disabled={pending || state.sent} className="btn btn-primary w-full justify-center !py-2.5">
        <MailIcon />
        {pending ? "Sending…" : state.sent ? "Sent" : "Send the link again"}
      </button>
      <p role="status" className="min-h-5 text-center text-sm text-muted">
        {state.sent ? `A new link is on its way to ${email}.` : state.error ?? ""}
      </p>
    </form>
  );
}
