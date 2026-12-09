"use client";

import { useActionState } from "react";
import { resendVerification, type ResendVerificationState } from "@/app/login/actions";

/** Asks an unverified user to confirm their address. Shown only where email does not really go out (a server without a mailer): elsewhere the app waits on the confirm-email page instead. */
export function VerifyEmailBanner({ email }: { email: string }) {
  const [state, action, pending] = useActionState<ResendVerificationState>(resendVerification, {});
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/25 bg-accent/5 px-4 py-3 text-sm">
      <div>
        <p className="font-medium">Confirm your email</p>
        <p className="text-muted">
          {state.sent
            ? `We sent a new link to ${email}.`
            : state.error ?? `We sent a link to ${email}. Confirming it lets password resets and usage alerts reach you.`}
        </p>
      </div>
      {!state.sent && (
        <form action={action}>
          <button type="submit" disabled={pending} className="btn btn-sm">
            {pending ? "Sending…" : "Resend link"}
          </button>
        </form>
      )}
    </div>
  );
}
