"use client";

import { ConfirmDelete } from "@/components/confirm-dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { WorkspaceTile } from "@/components/team/avatars";
import { MatchCheck } from "@/components/team/match-check";
import { PasswordMeter } from "@/components/team/password-meter";
import { changePassword, deleteAccount, saveProfile, type AccountFormState } from "./actions";
import { TrashIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";

const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;

function Feedback({ state }: { state: AccountFormState }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {state.error ? (
        <motion.p key={state.error} role="alert" initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-sm text-critical">
          {state.error}
        </motion.p>
      ) : state.done ? (
        <motion.p key={state.done} role="status" initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-sm text-good">
          {state.done}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

/** The name field. Save appears only once the name changes, and turns into a check when saved. */
export function ProfileForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(saveProfile, {});
  const [value, setValue] = useState(name);
  const [saved, setSaved] = useState(name);
  const dirty = value.trim().replace(/\s+/g, " ") !== saved;
  const reduce = useReducedMotion();
  useEffect(() => {
    if (state.done) setSaved(value.trim().replace(/\s+/g, " "));
    // A new result only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form action={action}>
      <label className="block">
        <span className="text-sm font-medium">Display name</span>
        <span className="mt-1.5 flex items-center gap-2">
          <input name="name" value={value} onChange={(e) => setValue(e.target.value)} maxLength={80} autoComplete="name" placeholder="How teammates see you" className="field flex-1" />
          <AnimatePresence mode="popLayout" initial={false}>
            {dirty ? (
              <motion.button key="save" type="submit" disabled={pending} initial={reduce ? false : { opacity: 0, scale: 0.8, x: -6 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.8 }} transition={SPRING} className="btn btn-primary">
                {pending ? "Saving…" : "Save"}
              </motion.button>
            ) : state.done ? (
              <motion.span key="ok" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 18 }} className="flex size-9 items-center justify-center rounded-full bg-good/15 text-good" role="status" aria-label="Saved">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <motion.path d="m3.5 8.5 3 3 6-7" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3, delay: 0.08 }} />
                </svg>
              </motion.span>
            ) : null}
          </AnimatePresence>
        </span>
        <span className="mt-1.5 block text-xs text-muted">Shown to the people in your workspaces instead of your email.</span>
      </label>
      {state.error && (
        <div className="mt-2">
          <Feedback state={state} />
        </div>
      )}
    </form>
  );
}

export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(changePassword, {});
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.done) {
      form.current?.reset();
      setPassword("");
      setConfirm("");
    }
  }, [state]);
  return (
    <form ref={form} action={action} className="space-y-4">
      {/* Lets password managers file the new password under the right account. */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <label className="block">
        <span className="text-sm font-medium">Current password</span>
        <input name="current" type="password" autoComplete="current-password" required className="field mt-1.5" />
      </label>
      <div className="grid gap-4">
        <label className="block">
          <span className="text-sm font-medium">New password</span>
          <input name="password" type="password" autoComplete="new-password" minLength={10} required value={password} onChange={(e) => setPassword(e.target.value)} className="field mt-1.5" />
          <PasswordMeter password={password} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Repeat it</span>
          <span className="relative mt-1.5 block">
            <input name="confirm" type="password" autoComplete="new-password" minLength={10} required value={confirm} onChange={(e) => setConfirm(e.target.value)} className="field !pr-10" />
            <MatchCheck show={confirm.length > 0 && confirm === password} />
          </span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className="btn btn-primary">
          {pending ? "Changing…" : "Change password"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export interface DeletionWorkspace {
  id: string;
  name: string;
  /** Sites deleted with it; absent for workspaces you only leave. */
  sites?: number;
}

export interface DeletionBlockerView {
  key: string;
  title: string;
  text: string;
  href: string;
  linkLabel: string;
}

/**
 * The danger zone, folded until asked for. Opened, it lists exactly what goes and what stays,
 * then asks for the password and a press-and-hold, so an account is never deleted by one slip.
 */
export function DeleteAccountPanel({ deletes, leaves, blockers }: { deletes: DeletionWorkspace[]; leaves: DeletionWorkspace[]; blockers: DeletionBlockerView[] }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<AccountFormState, FormData>(deleteAccount, {});
  const [password, setPassword] = useState("");
  const reduce = useReducedMotion();
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionTitle icon={<TrashIcon />} tone="red">
            Delete account
          </SectionTitle>
          <p className="mt-1 text-sm text-muted sm:pl-[2.375rem]">Removes you and every workspace only you are in. This cannot be undone.</p>
        </div>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="btn btn-danger">
            Delete account…
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="overflow-hidden">
            <div className="pt-5">
              {deletes.length + leaves.length > 0 && (
                <ul className="inset mb-4 divide-y divide-line">
                  {deletes.map((w) => (
                    <li key={w.id} className="flex items-center gap-3 px-3.5 py-2.5">
                      <WorkspaceTile name={w.name} id={w.id} size={26} />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{w.name}</span>
                      <span className="tabular text-xs text-muted">{w.sites ? `${w.sites} ${w.sites === 1 ? "site" : "sites"}` : "No sites"}</span>
                      <span className="rounded-full bg-critical/10 px-2 py-0.5 text-[0.6875rem] font-semibold text-critical">Deleted</span>
                    </li>
                  ))}
                  {leaves.map((w) => (
                    <li key={w.id} className="flex items-center gap-3 px-3.5 py-2.5">
                      <WorkspaceTile name={w.name} id={w.id} size={26} />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{w.name}</span>
                      <span className="rounded-full bg-surface-0 px-2 py-0.5 text-[0.6875rem] font-semibold text-muted ring-1 ring-line">You leave, it stays</span>
                    </li>
                  ))}
                </ul>
              )}

              {blockers.length > 0 ? (
                <div className="space-y-2.5">
                  <p className="text-sm font-medium">{blockers.length === 1 ? "One thing first:" : "A few things first:"}</p>
                  {blockers.map((b, i) => (
                    <motion.div
                      key={b.key}
                      initial={reduce ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...SPRING, delay: 0.08 * i }}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/35 bg-warning/10 px-3.5 py-3"
                    >
                      <div className="min-w-0 text-sm">
                        <p className="font-medium">{b.title}</p>
                        <p className="text-muted">{b.text}</p>
                      </div>
                      <Link href={b.href} className="btn btn-sm">
                        {b.linkLabel}
                      </Link>
                    </motion.div>
                  ))}
                  <button type="button" onClick={() => setOpen(false)} className="btn btn-sm mt-1">
                    Close
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <label className="block">
                    <span className="text-sm font-medium">Your password</span>
                    <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="field mt-1.5 sm:max-w-sm" />
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <ConfirmDelete
                      action={action}
                      title="Delete your account?"
                      description={
                        <>
                          You, {deletes.length === 1 ? "the workspace only you are in" : deletes.length > 1 ? `the ${deletes.length} workspaces only you are in` : "your sign-in"} and everything in {deletes.length === 1 ? "it" : "them"} are deleted for good. <span className="font-medium text-ink">This cannot be undone.</span>
                        </>
                      }
                      confirmLabel="Delete my account"
                      typeToConfirm="delete my account"
                      trigger={
                        <button disabled={!password || pending} className="btn btn-danger">
                          {pending ? "Deleting…" : "Delete my account…"}
                        </button>
                      }
                    >
                      <input type="hidden" name="password" value={password} />
                      <input type="hidden" name="understood" value="on" />
                    </ConfirmDelete>
                    <button type="button" onClick={() => setOpen(false)} className="btn">
                      Cancel
                    </button>
                  </div>
                  <Feedback state={state} />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
