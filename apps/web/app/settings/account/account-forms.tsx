"use client";

import { useActionState } from "react";
import { changePassword, deleteAccount, saveProfile, type AccountFormState } from "./actions";

function Feedback({ state }: { state: AccountFormState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm text-critical">
        {state.error}
      </p>
    );
  }
  return state.done ? (
    <p role="status" className="text-sm text-good">
      {state.done}
    </p>
  ) : null;
}

export function ProfileForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(saveProfile, {});
  return (
    <form action={action} className="mt-4 space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input name="name" defaultValue={name} maxLength={80} autoComplete="name" placeholder="Your name" className="field mt-1.5" />
        <span className="mt-1.5 block text-xs text-muted">Shown to the people in your workspaces.</span>
      </label>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(changePassword, {});
  return (
    <form action={action} className="mt-4 space-y-4" key={state.done}>
      {/* Lets password managers file the new password under the right account. */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <label className="block">
        <span className="text-sm font-medium">Current password</span>
        <input name="current" type="password" autoComplete="current-password" required className="field mt-1.5" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium">New password</span>
          <input name="password" type="password" autoComplete="new-password" minLength={10} required className="field mt-1.5" />
          <span className="mt-1.5 block text-xs text-muted">At least 10 characters.</span>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Repeat it</span>
          <input name="confirm" type="password" autoComplete="new-password" minLength={10} required className="field mt-1.5" />
        </label>
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? "Changing…" : "Change password"}
      </button>
    </form>
  );
}

export function DeleteAccountForm({ summary }: { summary: string }) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(deleteAccount, {});
  return (
    <form action={action} className="mt-4 space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Password</span>
        <input name="password" type="password" autoComplete="current-password" required className="field mt-1.5 sm:max-w-sm" />
      </label>
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" name="understood" required className="mt-0.5 size-4 accent-[var(--critical)]" />
        <span>{summary}</span>
      </label>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className="btn btn-danger">
        {pending ? "Deleting…" : "Delete my account"}
      </button>
    </form>
  );
}
