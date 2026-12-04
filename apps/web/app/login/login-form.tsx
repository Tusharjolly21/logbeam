"use client";

import { useActionState } from "react";
import { login, signup, type AuthFormState } from "./actions";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(mode === "login" ? login : signup, {});
  const input = "mt-1 block w-full rounded-md border border-line bg-surface-1 px-3 py-2 text-sm outline-none focus:border-accent";
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <input name="email" type="email" autoComplete={mode === "login" ? "username" : "email"} defaultValue={state.email} required className={input} />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Password</span>
        <input
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          minLength={mode === "signup" ? 10 : undefined}
          required
          className={input}
        />
        {mode === "signup" && <span className="mt-1 block text-xs text-muted">At least 10 characters.</span>}
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-accent px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {mode === "login" ? (pending ? "Logging in…" : "Log in") : pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
