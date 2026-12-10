"use client";

import { useActionState } from "react";
import { resendVerification, type ResendVerificationState } from "@/app/login/actions";
import { IconTile } from "./icon-tile";
import { MailIcon } from "./icons";

/** Asks an unverified user to confirm their address. Shown only where email does not really go out (a server without a mailer): elsewhere the app waits on the confirm-email page instead. */
export function VerifyEmailBanner({ email }: { email: string }) {
  const [state, action, pending] = useActionState<ResendVerificationState>(resendVerification, {});
  return (
    <div role="status" className="card mb-5 flex flex-wrap items-center gap-3 px-3.5 py-3 text-sm">
      <div className="flex min-w-0 grow basis-64 items-center gap-3">
        <IconTile>
          <MailIcon />
        </IconTile>
        <div className="min-w-0">
          <p className="font-medium">Confirm your email</p>
          <p className="break-words text-muted">
            {state.sent
              ? `We sent a new link to ${email}.`
              : state.error ?? `We sent a link to ${email}. Confirming it lets password resets and usage alerts reach you.`}
          </p>
        </div>
      </div>
      {!state.sent && (
        <form action={action} className="max-sm:pl-12">
          <button type="submit" disabled={pending} className="btn btn-sm">
            {pending ? "Sending…" : "Resend link"}
          </button>
        </form>
      )}
    </div>
  );
}
