"use client";

import { motion, useReducedMotion } from "framer-motion";
import { PersonAvatar, WorkspaceTile } from "@/components/team/avatars";

const IN = { type: "spring", stiffness: 260, damping: 18, mass: 0.9 } as const;

/**
 * The invitation as a small scene: the inviter and you spring in from either side, a beam draws
 * between you through the workspace, and a dot of light travels along it.
 */
export function InviteHero({ inviter, invitee, workspaceName, workspaceId, role }: { inviter: { id: string; email: string; name: string | null } | null; invitee: string; workspaceName: string; workspaceId: string; role: string }) {
  const reduce = useReducedMotion();
  const from = (x: number) => (reduce ? false : { x, opacity: 0, scale: 0.6 });
  return (
    <div className="tray">
      <div className="tray-body relative overflow-hidden px-6 pb-5 pt-6">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(60%_100%_at_50%_0%,var(--accent-wash),transparent)]" />
        <div className="relative flex items-center justify-between">
          <motion.div initial={from(-24)} animate={{ x: 0, opacity: 1, scale: 1 }} transition={IN}>
            {inviter ? <PersonAvatar label={inviter.name || inviter.email} seed={inviter.id} size={44} /> : <span className="block size-11" />}
          </motion.div>
          <svg className="absolute inset-x-12 top-1/2 h-6 -translate-y-1/2" viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden>
            <motion.path
              d="M0 12 H200"
              stroke="var(--accent)"
              strokeWidth="2"
              strokeDasharray="0 1"
              strokeLinecap="round"
              fill="none"
              initial={reduce ? false : { pathLength: 0, opacity: 0.2 }}
              animate={{ pathLength: 1, opacity: 0.45 }}
              transition={{ duration: 0.9, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            />
            {!reduce && (
              <motion.circle
                r="3"
                cy="12"
                fill="var(--accent)"
                initial={{ cx: 0, opacity: 0 }}
                animate={{ cx: [0, 200], opacity: [0, 1, 1, 0] }}
                transition={{ duration: 1.8, delay: 1.1, repeat: Infinity, repeatDelay: 1.4, ease: "easeInOut" }}
              />
            )}
          </svg>
          <motion.div className="relative z-10 rounded-2xl bg-surface-1 p-1 shadow-[var(--shadow-card)]" initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...IN, delay: 0.15 }}>
            <WorkspaceTile name={workspaceName} id={workspaceId} size={48} />
          </motion.div>
          <motion.div initial={from(24)} animate={{ x: 0, opacity: 1, scale: 1 }} transition={IN}>
            <PersonAvatar label={invitee} seed={invitee} size={44} pending />
          </motion.div>
        </div>
        <motion.p
          className="relative mt-5 text-center text-sm text-muted"
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...IN, delay: 0.35 }}
        >
          {inviter ? <span className="font-medium text-ink">{inviter.name || inviter.email}</span> : "You were"} {inviter ? "invited you" : "invited"} as{" "}
          <span className="ml-0.5 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent">{role}</span>
        </motion.p>
      </div>
    </div>
  );
}
