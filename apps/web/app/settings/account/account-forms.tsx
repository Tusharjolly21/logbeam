"use client";

import { ConfirmDelete } from "@/components/confirm-dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { LayersIcon, LockIcon, PersonIcon, TrashIcon } from "@/components/icons";
import { Reveal } from "@/components/install/parts";
import { DisclosureRow } from "@/components/settings/disclosure-row";
import { RowBody, RowTile, SettingsRow } from "@/components/settings/settings-ui";
import { MatchCheck } from "@/components/team/match-check";
import { PasswordMeter } from "@/components/team/password-meter";
import { changePassword, deleteAccount, saveProfile, type AccountFormState } from "./actions";

const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;

function Feedback({ state }: { state: AccountFormState }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {state.error ? (
        <motion.p
          key={state.error}
          role="alert"
          initial={{ opacity: 0, y: -3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="text-sm text-critical"
        >
          {state.error}
        </motion.p>
      ) : state.done ? (
        <motion.p
          key={state.done}
          role="status"
          initial={{ opacity: 0, y: -3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="text-sm text-good"
        >
          {state.done}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

/** The display name as a row: the field is the control, and Save appears only once the name changes, turning into a check when saved. */
export function DisplayNameRow({ name }: { name: string }) {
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
    <SettingsRow
      icon={
        <RowTile>
          <PersonIcon width={16} height={16} />
        </RowTile>
      }
      title="Display name"
      hint={state.error ? <span className="text-critical">{state.error}</span> : "Shown to the people in your workspaces instead of your email."}
      control={
        <form action={action} className="flex w-full items-center gap-2 sm:w-auto">
          <input
            name="name"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={80}
            autoComplete="name"
            placeholder="How teammates see you"
            aria-label="Display name"
            className="field h-[34px] w-full text-sm sm:w-56"
          />
          <AnimatePresence mode="popLayout" initial={false}>
            {dirty ? (
              <motion.button
                key="save"
                type="submit"
                disabled={pending}
                initial={reduce ? false : { opacity: 0, scale: 0.8, x: -6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={SPRING}
                className="btn btn-primary btn-sm"
              >
                {pending ? "Saving…" : "Save"}
              </motion.button>
            ) : state.done ? (
              <motion.span
                key="ok"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 600, damping: 18 }}
                className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-good/15 text-good"
                role="status"
                aria-label="Saved"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <motion.path d="m3.5 8.5 3 3 6-7" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3, delay: 0.08 }} />
                </svg>
              </motion.span>
            ) : null}
          </AnimatePresence>
        </form>
      }
    />
  );
}

/** The password as a row: "Change password" opens the form under it, which folds away once the change is made. */
export function PasswordRow({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  return (
    <DisclosureRow
      icon={
        <RowTile>
          <LockIcon width={16} height={16} />
        </RowTile>
      }
      title="Password"
      hint={done ? <span className="text-good">{done}</span> : "Changing it signs you out everywhere else. You stay signed in here."}
      label="Change password"
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setDone(null);
      }}
    >
      <PasswordForm
        email={email}
        onDone={(message) => {
          setDone(message);
          setOpen(false);
        }}
      />
    </DisclosureRow>
  );
}

function PasswordForm({ email, onDone }: { email: string; onDone: (message: string) => void }) {
  const [state, action, pending] = useActionState<AccountFormState, FormData>(changePassword, {});
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.done) {
      form.current?.reset();
      setPassword("");
      setConfirm("");
      onDone(state.done);
    }
    // A new result only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={form} action={action} className="space-y-4">
      {/* Lets password managers file the new password under the right account. */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <label className="block sm:max-w-sm">
        <span className="text-sm font-medium">Current password</span>
        <input name="current" type="password" autoComplete="current-password" required className="field mt-1.5" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium">New password</span>
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field mt-1.5"
          />
          <PasswordMeter password={password} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Repeat it</span>
          <span className="relative mt-1.5 block">
            <input
              name="confirm"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="field !pr-10"
            />
            <MatchCheck show={confirm.length > 0 && confirm === password} />
          </span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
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
export function DeleteAccountRow({
  deletes,
  leaves,
  blockers,
}: {
  deletes: DeletionWorkspace[];
  leaves: DeletionWorkspace[];
  blockers: DeletionBlockerView[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<AccountFormState, FormData>(deleteAccount, {});
  const [password, setPassword] = useState("");
  const reduce = useReducedMotion();
  return (
    <SettingsRow
      icon={
        <RowTile>
          <TrashIcon width={16} height={16} />
        </RowTile>
      }
      title="Delete account"
      hint="Removes you and every workspace only you are in. This cannot be undone."
      control={
        !open && (
          <button type="button" onClick={() => setOpen(true)} className="btn btn-danger btn-sm">
            Delete…
          </button>
        )
      }
    >
      <Reveal open={open}>
        <RowBody>
          <div>
            {deletes.length + leaves.length > 0 && (
              <ul className="inset mb-4 divide-y divide-line">
                {deletes.map((w) => (
                  <li key={w.id} className="flex items-center gap-3 px-3.5 py-2.5">
                    <LayersIcon width={15} height={15} className="shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{w.name}</span>
                    <span className="tabular text-xs text-muted">{w.sites ? `${w.sites} ${w.sites === 1 ? "site" : "sites"}` : "No sites"}</span>
                    <span className="rounded-full bg-critical/10 px-2 py-0.5 text-[0.6875rem] font-semibold text-critical">Deleted</span>
                  </li>
                ))}
                {leaves.map((w) => (
                  <li key={w.id} className="flex items-center gap-3 px-3.5 py-2.5">
                    <LayersIcon width={15} height={15} className="shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{w.name}</span>
                    <span className="rounded-full bg-surface-0 px-2 py-0.5 text-[0.6875rem] font-semibold text-muted ring-1 ring-line">
                      You leave, it stays
                    </span>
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
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="field mt-1.5 sm:max-w-sm"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <ConfirmDelete
                    action={action}
                    title="Delete your account?"
                    description={
                      <>
                        You,{" "}
                        {deletes.length === 1
                          ? "the workspace only you are in"
                          : deletes.length > 1
                            ? `the ${deletes.length} workspaces only you are in`
                            : "your sign-in"}{" "}
                        and everything in {deletes.length === 1 ? "it" : "them"} are deleted for good.{" "}
                        <span className="font-medium text-ink">This cannot be undone.</span>
                      </>
                    }
                    confirmLabel="Delete my account"
                    typeToConfirm="delete my account"
                    trigger={
                      <button disabled={!password || pending} className="btn btn-danger btn-sm">
                        {pending ? "Deleting…" : "Delete my account…"}
                      </button>
                    }
                  >
                    <input type="hidden" name="password" value={password} />
                    <input type="hidden" name="understood" value="on" />
                  </ConfirmDelete>
                  <button type="button" onClick={() => setOpen(false)} className="btn btn-sm">
                    Cancel
                  </button>
                </div>
                <Feedback state={state} />
              </div>
            )}
          </div>
        </RowBody>
      </Reveal>
    </SettingsRow>
  );
}
