"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPassword, type ResetPasswordState } from "../login/actions";
import { IconField } from "@/components/icon-field";
import { LockIcon } from "@/components/icons";

/** The link is checked only on submit: opening the page (or a mail scanner fetching it) does not use it up. */
export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<ResetPasswordState, FormData>(resetPassword, {});
  if (!token || state.expired) {
    return (
      <div role="alert" className="rounded-2xl border border-line bg-surface-1 p-4 text-sm">
        <p className="font-medium">This link does not work any more</p>
        <p className="mt-1 text-muted">Reset links work once and expire after 1 hour.</p>
        <Link href="/forgot-password" className="btn btn-primary btn-sm mt-3">
          Send a new link
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <label className="block">
        <span className="text-sm font-medium">New password</span>
        <IconField icon={<LockIcon />}>
          <input name="password" type="password" autoComplete="new-password" minLength={10} required className="field mt-1.5" />
        </IconField>
        <span className="mt-1.5 block text-xs text-muted">At least 10 characters.</span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Repeat it</span>
        <IconField icon={<LockIcon />}>
          <input name="confirm" type="password" autoComplete="new-password" minLength={10} required className="field mt-1.5" />
        </IconField>
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full !py-2.5">
        {pending ? "Saving…" : "Set new password"}
      </button>
    </form>
  );
}
