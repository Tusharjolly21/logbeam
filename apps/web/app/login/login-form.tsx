"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, signup, type AuthFormState } from "./actions";
import { TurnstileWidget } from "./turnstile-widget";

/** `turnstileSiteKey` turns on the bot check (sign-up only). */
export function AuthForm({ mode, turnstileSiteKey }: { mode: "login" | "signup"; turnstileSiteKey?: string }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(mode === "login" ? login : signup, {});
  const input = "field mt-1.5";
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <input name="email" type="email" autoComplete={mode === "login" ? "username" : "email"} defaultValue={state.email} required className={input} />
      </label>
      <label className="block">
        <span className="flex items-baseline justify-between">
          <span className="text-sm font-medium">Password</span>
          {mode === "login" && (
            <Link href="/forgot-password" className="text-xs font-medium text-accent hover:underline">
              Forgot password?
            </Link>
          )}
        </span>
        <input
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          minLength={mode === "signup" ? 10 : undefined}
          required
          className={input}
        />
        {mode === "signup" && <span className="mt-1.5 block text-xs text-muted">At least 10 characters.</span>}
      </label>
      {turnstileSiteKey && <TurnstileWidget siteKey={turnstileSiteKey} resetKey={state} />}
      {state.error && (
        <p role="alert" className="text-sm text-critical">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="btn btn-primary w-full !py-2.5"
      >
        {mode === "login" ? (pending ? "Logging in…" : "Log in") : pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
