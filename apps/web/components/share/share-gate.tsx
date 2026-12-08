"use client";

import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { useActionState, useEffect } from "react";
import { LockIcon } from "@/components/icons";
import { SiteIcon } from "@/components/site-icon";
import { unlockShare, type UnlockState } from "@/app/share/[token]/actions";

/**
 * The door of a password-protected share link: the site's icon and name, one field, and a spring shake on a wrong
 * password. Nothing about the site's numbers is on this page.
 */
export function ShareGate({ token, name, domain }: { token: string; name: string; domain: string }) {
  const [state, unlock, pending] = useActionState<UnlockState, FormData>(unlockShare, {});
  const shake = useAnimationControls();
  const reduce = useReducedMotion();
  useEffect(() => {
    if (state.attempt && !reduce) void shake.start({ x: [0, -10, 9, -6, 4, 0], transition: { duration: 0.42, ease: "easeOut" } });
  }, [state.attempt, reduce, shake]);
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
        className="tray w-full max-w-sm"
      >
        <div className="tray-body flex flex-col items-center px-6 pb-6 pt-8 text-center">
          <div className="relative">
            <SiteIcon domain={domain} size={52} />
            <span className="absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface-1 text-muted">
              <LockIcon width={12} height={12} />
            </span>
          </div>
          <h2 className="mt-5 text-base font-medium">{name}</h2>
          <p className="mt-1 text-sm text-muted">This dashboard has a password. Ask whoever sent you the link.</p>
          <motion.form animate={shake} action={unlock} className="mt-6 w-full space-y-3 text-left">
            <input type="hidden" name="token" value={token} />
            <label className="block">
              <span className="sr-only">Password</span>
              <input
                name="password"
                type="password"
                required
                autoFocus
                autoComplete="current-password"
                placeholder="Password"
                aria-invalid={state.error ? true : undefined}
                aria-describedby={state.error ? "gate-error" : undefined}
                className="field"
              />
            </label>
            {state.error && (
              <p id="gate-error" role="alert" className="text-sm text-critical">
                {state.error}
              </p>
            )}
            <button type="submit" disabled={pending} className="btn btn-primary w-full">
              {pending ? "Checking…" : "View dashboard"}
            </button>
          </motion.form>
        </div>
      </motion.div>
    </div>
  );
}
