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
import { MailIcon, PersonIcon } from "@/components/icons";
import { ConfirmDialog, DialogActions } from "@/components/confirm-dialog";
import { RowBody, RowTile, SettingsGroup, SettingsRow } from "@/components/settings/settings-ui";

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
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = (m: string) => {
    setMessage(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 2800);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <>
      <div className="space-y-7 pb-4">
        {inviteRoles.length > 0 && (
          <InviteGroup
            roles={inviteRoles}
            members={members.length}
            pending={invites.filter((i) => i.left > 0).length}
            limit={seats.limit}
            onSent={(m) => toast(m)}
          />
        )}

        <SettingsGroup title={`People · ${members.length}`} hint="The owner first, then by the day they joined">
          <AnimatePresence initial={false}>
            {members.map((m) => (
              <MemberRow key={m.userId} m={m} workspaceName={workspaceName} toast={toast} />
            ))}
          </AnimatePresence>
        </SettingsGroup>

        {invites.length > 0 && (
          <SettingsGroup title={`Invitations · ${invites.length}`} hint="Each link works once, for its address only, for 7 days">
            <AnimatePresence initial={false}>
              {invites.map((i) => (
                <InviteRow key={i.id} i={i} toast={toast} />
              ))}
            </AnimatePresence>
          </SettingsGroup>
        )}

        {roles}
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

function InviteGroup({ roles, members, pending, limit, onSent }: { roles: RoleOption[]; members: number; pending: number; limit: number | null; onSent: (m: string) => void }) {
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

  // Without a seat limit there is nothing to meter, and the People heading already gives the count.
  return (
    <SettingsGroup title="Invite someone" footer={limit === null ? undefined : <SeatMeter members={members} pending={pending} limit={limit} />}>
      {full ? (
        <SettingsRow
          icon={<RowTile><MailIcon width={16} height={16} /></RowTile>}
          title="Every seat is taken"
          hint="Remove someone, or move to a plan with more seats."
          control={
            <Link href="/billing" className="btn btn-sm">
              See plans
            </Link>
          }
        />
      ) : (
        <SettingsRow icon={<RowTile><MailIcon width={16} height={16} /></RowTile>} title="Invite by email" hint="They get an email with a link that works for 7 days.">
          <RowBody>
            <form ref={form} action={action} className="space-y-2.5">
              <input type="hidden" name="role" value={role} />
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-w-[12rem] flex-1">
                  <span className="sr-only">Email address</span>
                  <input name="email" type="email" required maxLength={254} placeholder="name@company.com" autoComplete="off" className="field h-[34px] text-sm" />
                </label>
                <Segmented label="Role" items={roles.map((r) => ({ key: r.value, label: r.label }))} value={role} onChange={setRole} />
                <motion.button type="submit" disabled={busy} whileTap={reduce ? undefined : { scale: 0.97 }} className="btn btn-primary btn-sm">
                  {busy ? "Sending…" : "Send invite"}
                </motion.button>
              </div>
              <div className="min-h-5 text-xs leading-snug">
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
            </form>
          </RowBody>
        </SettingsRow>
      )}
    </SettingsGroup>
  );
}

type Confirm = { title: string; subject?: string; text: string; label: string; run: () => void } | null;

const FADE = {
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

/** One person's row, an inline error under it when an action fails, and the "are you sure?" dialog. */
function Row({
  avatar,
  title,
  hint,
  control,
  confirm,
  onCancel,
  busy,
  error,
}: {
  avatar: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  control: ReactNode;
  confirm: Confirm;
  onCancel: () => void;
  busy: boolean;
  error?: string;
}) {
  const reduce = useReducedMotion();
  const fade = reduce ? {} : FADE;
  return (
    <motion.div {...fade} transition={ROW} className={busy ? "opacity-60" : ""}>
      <SettingsRow icon={avatar} title={title} hint={error ? <span role="alert" className="text-critical">{error}</span> : hint} control={control} />
      <ConfirmDialog open={confirm !== null && !error} onClose={onCancel} title={confirm?.title ?? ""} subject={confirm?.subject} description={confirm?.text} icon={<PersonIcon />}>
        {() => <DialogActions onCancel={onCancel} onConfirm={confirm?.run} confirmLabel={confirm?.label ?? ""} busy={busy} />}
      </ConfirmDialog>
    </motion.div>
  );
}

/** A role as a quiet chip, with a small crown for the owner. */
function RoleChip({ role, label }: { role: string; label: string }) {
  return (
    <span data-small className="inline-flex items-center gap-1 rounded-full border border-line bg-[var(--surface-2)] px-2.5 py-1 text-xs text-muted">
      {role === "owner" && (
        <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
          <path d="M2 5.5 5 8l3-4.5L11 8l3-2.5-1.2 7H3.2Z" />
        </svg>
      )}
      {label}
    </span>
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
          title: "Make them the owner?",
          subject: who,
          text: "They get full control of the workspace, including billing. You become an admin.",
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
          title: "Remove from the workspace?",
          subject: who,
          text: "They lose access to every website here right away. You can invite them again later.",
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
          title: "Leave this workspace?",
          subject: workspaceName,
          text: "You lose access to its websites right away, and need a new invitation to come back.",
          label: "Leave",
          run: () => run(leaveWorkspace, {}),
        }),
    });
  }

  return (
    <Row
      avatar={<PersonAvatar label={who} seed={m.userId} size={36} />}
      title={
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{who}</span>
          {m.self && <span className="rounded-full border border-line px-1.5 py-px text-[0.6875rem] text-muted">You</span>}
        </span>
      }
      hint={<span className="block truncate">{m.name ? `${m.email} · Joined ${m.joined}` : `Joined ${m.joined}`}</span>}
      control={
        <>
          {m.roleOptions.length > 0 ? (
            <RolePicker value={m.role} options={m.roleOptions} disabled={pending} label={`Role of ${who}`} onChange={(role) => run(changeRole, { userId: m.userId, role })} />
          ) : (
            <RoleChip role={m.role} label={m.roleLabel} />
          )}
          <ActionsMenu label={`More for ${who}`} actions={actions} />
        </>
      }
      confirm={confirm}
      onCancel={() => setConfirm(null)}
      busy={pending}
      error={error}
    />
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
              title: "Withdraw this invitation?",
              subject: i.email,
              text: "The link in their email stops working. You can invite them again any time.",
              label: "Withdraw",
              run: () => run(revokeInvite, { inviteId: i.id }),
            }),
        },
      ]
    : [];
  return (
    <Row
      avatar={<PersonAvatar label={i.email} seed={i.email} size={36} pending />}
      title={<span className="block truncate">{i.email}</span>}
      hint={
        <span className={`inline-flex items-center gap-1.5 ${expired ? "text-critical" : ""}`}>
          <ExpiryRing left={i.left} />
          {i.expiry}
        </span>
      }
      control={
        <>
          <RoleChip role={i.role} label={i.roleLabel} />
          <ActionsMenu label={`More for ${i.email}`} actions={actions} />
        </>
      }
      confirm={confirm}
      onCancel={() => setConfirm(null)}
      busy={pending}
      error={error}
    />
  );
}
