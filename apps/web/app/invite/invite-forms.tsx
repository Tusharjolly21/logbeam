"use client";

import { useActionState, useState } from "react";
import { MatchCheck } from "@/components/team/match-check";
import { PasswordMeter } from "@/components/team/password-meter";
import { acceptInvite, joinWithNewAccount, type InviteActionState } from "./actions";
import { IconField } from "@/components/icon-field";
import { LockIcon } from "@/components/icons";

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
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const matches = confirm.length > 0 && confirm === password;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {/* Lets password managers save the new password under the invited address. */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <label className="block">
        <span className="text-sm font-medium">Choose a password</span>
        <IconField icon={<LockIcon />}>
          <input name="password" type="password" autoComplete="new-password" minLength={10} required value={password} onChange={(e) => setPassword(e.target.value)} className="field mt-1.5" />
        </IconField>
        <PasswordMeter password={password} />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Repeat it</span>
        <span className="relative mt-1.5 block">
          <IconField icon={<LockIcon />}>
            <input name="confirm" type="password" autoComplete="new-password" minLength={10} required value={confirm} onChange={(e) => setConfirm(e.target.value)} className="field !pr-10" />
          </IconField>
          <MatchCheck show={matches} />
        </span>
      </label>
      <ErrorText state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary w-full !py-2.5">
        {pending ? "Creating account…" : "Create account and join"}
      </button>
    </form>
  );
}
