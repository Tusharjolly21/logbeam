"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Segmented } from "@/components/segmented";
import { ActionsMenu, type MenuAction } from "@/components/team/actions-menu";
import { PersonAvatar } from "@/components/team/avatars";
import { RolePicker, type RoleOption } from "@/components/team/role-picker";
import { SeatMeter } from "@/components/team/seat-meter";
import { changeRole, inviteMember, leaveWorkspace, removeMember, resendInvite, revokeInvite, transferOwnership, type MemberActionState } from "./actions";
import { MailIcon, PeopleIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";

export interface MemberRowData {
  userId: string;
  name: string | null;
  email: string;
  role: "owner" | "admin" | "viewer";
  roleLabel: string;
  joined: string;
  self: boolean;
  /** Roles this viewer may pick for the row; empty when they cannot change it. */
  roleOptions: RoleOption[];
  canRemove: boolean;
  canMakeOwner: boolean;
  canLeave: boolean;
}

export interface InviteRowData {
  id: string;
  email: string;
  role: "admin" | "viewer";
  roleLabel: string;
  expiry: string;
  /** Share of the 7 days left, 0 to 1. */
  left: number;
  canManage: boolean;
}

interface Props {
  workspaceName: string;
  members: MemberRowData[];
  invites: InviteRowData[];
  /** Roles the viewer may invite with; empty when they cannot invite. */
  inviteRoles: RoleOption[];
  seats: { limit: number | null };
  /** Shown under the team list. */
  roles: ReactNode;
}

type Action = (prev: MemberActionState, form: FormData) => Promise<MemberActionState>;
const ROW = { type: "spring", stiffness: 380, damping: 34 } as const;

/** Runs a server action with plain fields, reporting success to the toast and errors inline. */
function useRun(toast: (s: string) => void) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const run = (action: Action, fields: Record<string, string>, onDone?: () => void) =>
    start(async () => {
      const form = new FormData();
      for (const [k, v] of Object.entries(fields)) form.set(k, v);
      const r = await action({}, form);
      setError(r.error);
      if (!r.error) {
        if (r.done) toast(r.done);
        onDone?.();
      }
    });
  return { run, pending, error, clearError: () => setError(undefined) };
}

export function TeamView({ workspaceName, members, invites, inviteRoles, seats, roles }: Props) {
  const [message, setMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<"people" | "invites">("people");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = (m: string) => {
    setMessage(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 2800);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const shown = tab === "invites" && invites.length === 0 ? "people" : tab;

  return (
    <>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-5">
          <section className="card p-5">
            <SectionTitle icon={<PeopleIcon />} tone="blue">Team</SectionTitle>
            <div className="mt-3">
              <Segmented
                label="Team list"
                items={[
                  { key: "people", label: `People · ${members.length}` },
                  { key: "invites", label: `Invitations · ${invites.length}` },
                ]}
                value={shown}
                onChange={(k) => setTab(k as "people" | "invites")}
              />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {shown === "people" ? "The owner first, then by the day they joined." : "Each link works once, for its address only, for 7 days. Sending again replaces the link."}
            </p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={shown} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }} className="tray mt-4 overflow-x-auto">
                {shown === "people" ? (
                  <table className="dtable min-w-[560px]">
                    <thead>
                      <tr>
                        <th className="text-left">Person</th>
                        <th className="w-36 text-left">Role</th>
                        <th className="w-32 text-right">Joined</th>
                        <th className="w-12">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <AnimatePresence initial={false}>
                        {members.map((m) => (
                          <MemberRow key={m.userId} m={m} workspaceName={workspaceName} toast={toast} />
                        ))}
                      </AnimatePresence>
                    </tbody>
                  </table>
                ) : (
                  <table className="dtable min-w-[560px]">
                    <thead>
                      <tr>
                        <th className="text-left">Invited</th>
                        <th className="w-36 text-left">Role</th>
                        <th className="w-40 text-right">Link</th>
                        <th className="w-12">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <AnimatePresence initial={false}>
                        {invites.map((i) => (
                          <InviteRow key={i.id} i={i} toast={toast} />
                        ))}
                      </AnimatePresence>
                    </tbody>
                  </table>
                )}
              </motion.div>
            </AnimatePresence>
          </section>
          {roles}
        </div>

        <div className="space-y-5 lg:sticky lg:top-24">
          {inviteRoles.length > 0 && (
            <InviteComposer
              roles={inviteRoles}
              members={members.length}
              pending={invites.filter((i) => i.left > 0).length}
              limit={seats.limit}
              onSent={(m) => {
                toast(m);
                setTab("invites");
              }}
            />
          )}
        </div>
      </div>

      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            role="status"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 520, damping: 30 }}
            style={{ x: "-50%" }}
            className="fixed bottom-6 left-1/2 z-50 flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-surface-1 shadow-[var(--shadow-pop)]"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <motion.path d="m3.5 8.5 3 3 6-7" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.1 }} />
            </svg>
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function InviteComposer({ roles, members, pending, limit, onSent }: { roles: RoleOption[]; members: number; pending: number; limit: number | null; onSent: (m: string) => void }) {
  const [role, setRole] = useState(roles.at(-1)!.value);
  const [state, action, busy] = useActionState<MemberActionState, FormData>(inviteMember, {});
  const form = useRef<HTMLFormElement>(null);
  const reduce = useReducedMotion();
  const full = limit !== null && members + pending >= limit;
  const help = roles.find((r) => r.value === role)?.help;

  useEffect(() => {
    if (state.done) {
      form.current?.reset();
      onSent(state.done);
    }
    // Only when a new result arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <section className="card p-5">
      <SectionTitle icon={<MailIcon />}>Invite people</SectionTitle>
      <p className="mt-1 text-xs leading-relaxed text-muted">They get an email with a link that works for 7 days.</p>
      {full ? (
        <div className="mt-4 rounded-xl border border-warning/35 bg-warning/10 px-3.5 py-3 text-sm">
          <p className="font-medium">Every seat is taken</p>
          <p className="mt-0.5 text-muted">Remove someone, or move to a plan with more seats.</p>
          <Link href="/billing" className="btn btn-sm mt-3">
            See plans
          </Link>
        </div>
      ) : (
        <form ref={form} action={action} className="mt-4 space-y-3">
          <input type="hidden" name="role" value={role} />
          <label className="relative block">
            <span className="sr-only">Email address</span>
            <svg
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              aria-hidden
            >
              <rect x="2" y="3.5" width="12" height="9" rx="2" />
              <path d="m2.8 4.5 5.2 4 5.2-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <input name="email" type="email" required maxLength={254} placeholder="name@company.com" autoComplete="off" className="field !pl-10" />
          </label>
          <div>
            <Segmented label="Role" items={roles.map((r) => ({ key: r.value, label: r.label }))} value={role} onChange={setRole} />
            <div className="mt-1.5 min-h-8 text-xs leading-snug">
              <AnimatePresence mode="wait" initial={false}>
                {state.error && !busy ? (
                  <motion.p key="err" role="alert" initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-critical">
                    {state.error}
                  </motion.p>
                ) : (
                  <motion.p key={role} initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 3 }} transition={{ duration: 0.16 }} className="text-muted">
                    {help}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </div>
          <motion.button type="submit" disabled={busy} whileTap={reduce ? undefined : { scale: 0.97 }} className="btn btn-primary w-full">
            {busy ? "Sending…" : "Send invite"}
          </motion.button>
        </form>
      )}
      <div className="mt-4 border-t border-line pt-3.5">
        <SeatMeter members={members} pending={pending} limit={limit} />
      </div>
    </section>
  );
}

type Confirm = { text: string; label: string; run: () => void } | null;

const FADE = {
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

/** One table row, then (when asked) a confirm strip under it that unfolds in place. */
function Row({ children, confirm, onCancel, busy, error }: { children: ReactNode; confirm: Confirm; onCancel: () => void; busy: boolean; error?: string }) {
  const reduce = useReducedMotion();
  const fade = reduce ? {} : FADE;
  return (
    <>
      <motion.tr {...fade} transition={ROW} className={busy ? "opacity-60" : ""}>
        {children}
      </motion.tr>
      <AnimatePresence initial={false}>
        {(confirm || error) && (
          <motion.tr key="more" {...fade} transition={ROW}>
            <td colSpan={4} className="!border-t-0 !pt-0">
              <motion.div initial={reduce ? false : { height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={ROW} className="overflow-hidden">
                {confirm && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-0 px-3.5 py-2.5 ring-1 ring-line">
                    <p className="text-sm">{confirm.text}</p>
                    <div className="flex gap-2">
                      <button type="button" onClick={onCancel} className="btn btn-sm">
                        Cancel
                      </button>
                      <button type="button" disabled={busy} onClick={confirm.run} className="btn btn-sm !border-critical !bg-critical !text-white">
                        {busy ? "Working…" : confirm.label}
                      </button>
                    </div>
                  </div>
                )}
                {error && (
                  <p role="alert" className="pt-1.5 text-xs text-critical">
                    {error}
                  </p>
                )}
              </motion.div>
            </td>
          </motion.tr>
        )}
      </AnimatePresence>
    </>
  );
}

function MemberRow({ m, workspaceName, toast }: { m: MemberRowData; workspaceName: string; toast: (s: string) => void }) {
  const { run, pending, error, clearError } = useRun(toast);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const who = m.name ?? m.email;
  const ask = (c: NonNullable<Confirm>) => {
    clearError();
    setConfirm(c);
  };
  const actions: MenuAction[] = [];
  if (m.canMakeOwner) {
    actions.push({
      label: "Make owner",
      onSelect: () =>
        ask({
          text: `Make ${who} the owner? You become an admin.`,
          label: "Make owner",
          run: () => run(transferOwnership, { userId: m.userId }, () => setConfirm(null)),
        }),
    });
  }
  if (m.canRemove) {
    actions.push({
      label: "Remove from workspace",
      danger: true,
      onSelect: () =>
        ask({
          text: `Remove ${who}? They lose access right away.`,
          label: "Remove",
          run: () => run(removeMember, { userId: m.userId }),
        }),
    });
  }
  if (m.canLeave) {
    actions.push({
      label: `Leave ${workspaceName}`,
      danger: true,
      onSelect: () =>
        ask({
          text: `Leave ${workspaceName}? You need a new invitation to come back.`,
          label: "Leave",
          run: () => run(leaveWorkspace, {}),
        }),
    });
  }

  return (
    <Row confirm={confirm} onCancel={() => setConfirm(null)} busy={pending} error={error}>
      <td>
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar label={who} seed={m.userId} size={30} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-medium">
              <span className="truncate">{who}</span>
              {m.self && <span className="rounded-full bg-accent/10 px-1.5 py-px text-[0.6875rem] font-semibold text-accent">You</span>}
            </p>
            {m.name && <p className="truncate text-xs text-muted">{m.email}</p>}
          </div>
        </div>
      </td>
      <td>
        {m.roleOptions.length > 0 ? (
          <RolePicker value={m.role} options={m.roleOptions} disabled={pending} label={`Role of ${who}`} onChange={(role) => run(changeRole, { userId: m.userId, role })} />
        ) : (
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.8125rem] font-medium ${m.role === "owner" ? "bg-accent/10 text-accent" : "bg-surface-0 text-muted"}`}>
            {m.role === "owner" && (
              <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
                <path d="M2 5.5 5 8l3-4.5L11 8l3-2.5-1.2 7H3.2Z" />
              </svg>
            )}
            {m.roleLabel}
          </span>
        )}
      </td>
      <td className="whitespace-nowrap text-right text-muted">{m.joined}</td>
      <td>
        <div className="flex justify-end">
          <ActionsMenu label={`More for ${who}`} actions={actions} />
        </div>
      </td>
    </Row>
  );
}

/** A ring that empties as the 7 days of an invitation run out. */
function ExpiryRing({ left }: { left: number }) {
  const r = 7;
  const c = 2 * Math.PI * r;
  const tone = left <= 0 ? "var(--critical)" : left < 0.3 ? "var(--tone-orange)" : "var(--accent)";
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden className="-rotate-90">
      <circle cx="9" cy="9" r={r} fill="none" stroke="var(--border)" strokeWidth="2" />
      <motion.circle
        cx="9"
        cy="9"
        r={r}
        fill="none"
        stroke={tone}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - Math.max(0, left)) }}
        transition={{ type: "spring", stiffness: 120, damping: 20 }}
      />
    </svg>
  );
}

function InviteRow({ i, toast }: { i: InviteRowData; toast: (s: string) => void }) {
  const { run, pending, error } = useRun(toast);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const expired = i.left <= 0;
  const actions: MenuAction[] = i.canManage
    ? [
        {
          label: expired ? "Send a new invitation" : "Resend invitation",
          onSelect: () => run(resendInvite, { email: i.email, role: i.role }),
        },
        {
          label: "Withdraw invitation",
          danger: true,
          onSelect: () =>
            setConfirm({
              text: `Withdraw the invitation to ${i.email}? The link stops working.`,
              label: "Withdraw",
              run: () => run(revokeInvite, { inviteId: i.id }),
            }),
        },
      ]
    : [];
  return (
    <Row confirm={confirm} onCancel={() => setConfirm(null)} busy={pending} error={error}>
      <td>
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar label={i.email} seed={i.email} size={30} pending />
          <span className="truncate font-medium">{i.email}</span>
        </div>
      </td>
      <td>
        <span className="inline-flex rounded-full bg-surface-0 px-2.5 py-0.5 text-[0.8125rem] font-medium text-muted">{i.roleLabel}</span>
      </td>
      <td className={`whitespace-nowrap text-right ${expired ? "text-critical" : "text-muted"}`}>
        <span className="inline-flex items-center gap-1.5">
          <ExpiryRing left={i.left} />
          {i.expiry}
        </span>
      </td>
      <td>
        <div className="flex justify-end">
          <ActionsMenu label={`More for ${i.email}`} actions={actions} />
        </div>
      </td>
    </Row>
  );
}
