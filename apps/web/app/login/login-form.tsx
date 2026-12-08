"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, signup, type AuthFormState } from "./actions";
import { TurnstileWidget } from "./turnstile-widget";
import { LockIcon, MailIcon } from "@/components/icons";
import { IconField } from "@/components/icon-field";

/** `turnstileSiteKey` turns on the bot check (sign-up only). */
/** `next` is where to go after logging in (an invitation link); `email` pre-fills the address. */
export function AuthForm({ mode, turnstileSiteKey, next, email }: { mode: "login" | "signup"; turnstileSiteKey?: string; next?: string; email?: string }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(mode === "login" ? login : signup, {});
  const input = "field mt-1.5";
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <label className="block">
        <span className="text-sm font-medium">Email</span>
        <IconField icon={<MailIcon />}>
          <input name="email" type="email" autoComplete={mode === "login" ? "username" : "email"} defaultValue={state.email ?? email} required className={input} />
        </IconField>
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
        <IconField icon={<LockIcon />}>
          <input
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={mode === "signup" ? 10 : undefined}
            required
            className={input}
          />
        </IconField>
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
