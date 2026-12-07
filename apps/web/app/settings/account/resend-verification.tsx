"use client";

import { useActionState } from "react";
import { resendVerification, type ResendVerificationState } from "@/app/login/actions";

/** "Not verified" with a button that sends a new confirmation link. */
export function ResendVerification() {
  const [state, action, pending] = useActionState<ResendVerificationState>(resendVerification, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <span className="chip">Not verified</span>
      {state.sent ? (
        <span className="text-xs text-good">New link sent.</span>
      ) : (
        <button type="submit" disabled={pending} className="text-xs font-medium text-accent hover:underline">
          {pending ? "Sending…" : "Send a new confirmation link"}
        </button>
      )}
      {state.error && <span className="text-xs text-critical">{state.error}</span>}
    </form>
  );
}
