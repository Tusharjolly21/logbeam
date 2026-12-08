"use client";

import { useActionState } from "react";
import { requestPasswordReset, type ForgotPasswordState } from "../login/actions";
import { IconField } from "@/components/icon-field";
import { MailIcon } from "@/components/icons";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<ForgotPasswordState, FormData>(requestPasswordReset, {});
  if (state.sent) {
    return (
      <div role="status" className="rounded-2xl border border-line bg-surface-1 p-4 text-sm">
        <p className="font-medium">Check your inbox</p>
        <p className="mt-1 text-muted">
          If <span className="font-medium text-ink">{state.email}</span> has a LogBeam account, a reset link is on its way. It expires in 1 hour. Nothing
          there after a few minutes? Check spam.
        </p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <IconField icon={<MailIcon />}>
          <input name="email" type="email" autoComplete="email" defaultValue={state.email} required className="field mt-1.5" />
        </IconField>
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full !py-2.5">
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}
