"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-chip";
import { CheckIcon } from "@/components/icons";
import { CODING_AGENTS } from "@/lib/install/agents";
import type { InstallView } from "@/lib/install-status/status";

/* The pieces the install steps and the setup steps on empty pages share. */

export const SPRING = { type: "spring", stiffness: 420, damping: 38 } as const;

/** The agents' logos, overlapping a little, each named on hover and for screen readers. */
export function AgentStack() {
  return (
    <span className="flex items-center" role="list" aria-label={`Works with ${CODING_AGENTS.map((a) => a.name).join(", ")}`}>
      {CODING_AGENTS.map((a, i) => (
        <span
          key={a.name}
          role="listitem"
          title={a.name}
          aria-label={a.name}
          className="flex size-6 items-center justify-center rounded-full border border-line bg-[var(--surface-1)] shadow-[0_0_0_2px_var(--surface-1)]"
          style={{ marginLeft: i === 0 ? 0 : -6, zIndex: CODING_AGENTS.length - i }}
        >
          <BrandMark id={a.mark} size={12} />
        </span>
      ))}
    </span>
  );
}

/** "Waiting" with a pulsing dot, or "Live" with a check, as a small pill. */
export function LivePill({ view }: { view: InstallView }) {
  const live = view.tone === "good";
  const dot = view.tone === "waiting" ? "bg-warning" : "bg-muted";
  return (
    <span className={`flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs ${live ? "border-good/30 bg-good/10 text-good" : "border-line bg-[var(--surface-2)] text-muted"}`}>
      {live ? (
        <CheckIcon width={12} height={12} />
      ) : (
        <span className="relative flex size-2 shrink-0" aria-hidden>
          <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:hidden ${dot}`} />
          <span className={`relative inline-flex size-2 rounded-full ${dot}`} />
        </span>
      )}
      {live ? "Live" : view.tone === "waiting" ? "Waiting" : "Checking"}
    </span>
  );
}

export function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={reduce ? { duration: 0 } : SPRING}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * A numbered step: an icon on a soft tile with its number, a name and a muted line, and its control at the end (under
 * the text on a phone, or left out there with `wideOnly`).
 */
export function Step({ n, icon, title, hint, children, last = false, wideOnly = false }: { n: number; icon: ReactNode; title: string; hint: string; children: ReactNode; last?: boolean; wideOnly?: boolean }) {
  return (
    <li className={`flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-3.5 ${last ? "" : "border-b border-line"}`}>
      <span className="relative flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-2)] text-ink" aria-hidden>
        {icon}
        <span className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full border border-line bg-[var(--surface-1)] text-[0.6rem] font-medium tabular-nums text-muted">{n}</span>
      </span>
      <div className="min-w-[11rem] flex-1">
        <p className="text-sm">{title}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <div className={`ml-[3.125rem] shrink-0 sm:ml-0 ${wideOnly ? "hidden sm:flex" : "flex"}`}>{children}</div>
    </li>
  );
}
