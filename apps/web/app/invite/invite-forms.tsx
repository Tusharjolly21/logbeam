"use client";

import { useActionState } from "react";
import { acceptInvite, joinWithNewAccount, type InviteActionState } from "./actions";

function ErrorText({ state }: { state: InviteActionState }) {
  return state.error ? (
    <p role="alert" className="text-sm text-critical">
      {state.error}
    </p>
  ) : null;
}

export function AcceptForm({ token, workspaceName }: { token: string; workspaceName: string }) {
  const [state, action, pending] = useActionState<InviteActionState, FormData>(acceptInvite, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <ErrorText state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary w-full !py-2.5">
        {pending ? "Joining…" : `Join ${workspaceName}`}
      </button>
    </form>
  );
}

export function NewAccountForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState<InviteActionState, FormData>(joinWithNewAccount, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <input type="email" value={email} readOnly autoComplete="username" className="field mt-1.5 text-muted" />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Choose a password</span>
        <input name="password" type="password" autoComplete="new-password" minLength={10} required className="field mt-1.5" />
        <span className="mt-1.5 block text-xs text-muted">At least 10 characters.</span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Repeat it</span>
        <input name="confirm" type="password" autoComplete="new-password" minLength={10} required className="field mt-1.5" />
      </label>
      <ErrorText state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary w-full !py-2.5">
        {pending ? "Creating account…" : "Create account and join"}
      </button>
    </form>
  );
}
