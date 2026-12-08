"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { formatCount, formatRate } from "@/lib/format";
import { ArrowRightIcon, EnterIcon, FileIcon, LogoutIcon, RouteIcon } from "./icons";

export interface ExplorerColumnView {
  /** Stable per position and prefix, so a column re-animates only when what it follows changes. */
  id: string;
  title: string;
  total: number;
  rows: { key: string; sessions: number; selected: boolean; href: string }[];
  exits: number | null;
  others: number;
}

const SPRING = { type: "spring", stiffness: 420, damping: 36, mass: 0.8 } as const;

/**
 * The journeys explorer: a column of pages per step. Picking a page opens a column of what sessions
 * did next; picking it again closes the columns after it. Columns slide in from the left and the
 * share bars grow from zero, both off under reduced motion.
 */
export function JourneyExplorer({ columns }: { columns: ExplorerColumnView[] }) {
  const reduce = useReducedMotion();
  const last = columns.length - 1;
  return (
    <div className="-mx-5 overflow-x-auto px-5 pb-2 [scrollbar-width:thin]">
      <ol className="flex min-w-max items-stretch gap-3">
        <AnimatePresence initial={false} mode="popLayout">
          {columns.map((col, i) => (
            <motion.li
              key={col.id}
              layout={!reduce}
              initial={reduce ? false : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, x: -12, transition: { duration: 0.15 } }}
              transition={SPRING}
              className="flex items-stretch gap-3"
            >
              {i > 0 && (
                <span aria-hidden className="flex items-center text-muted">
                  <ArrowRightIcon width={14} height={14} />
                </span>
              )}
              <section aria-label={col.title} className={`inset flex w-[14.5rem] flex-col rounded-2xl p-3 ${i === last ? "ring-1 ring-accent/30" : ""}`}>
                <header className="mb-2 flex items-baseline justify-between gap-2 px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{col.title}</h3>
                  <span className="tabular text-xs text-muted">{formatCount(col.total)} sessions</span>
                </header>
                <ul className="space-y-1">
                  {col.rows.map((r, j) => {
                    const share = col.total ? r.sessions / col.total : 0;
                    return (
                      <li key={r.key}>
                        <Link
                          href={r.href}
                          scroll={false}
                          aria-current={r.selected ? "step" : undefined}
                          title={r.selected ? `Close the steps after ${r.key}` : `See where sessions went after ${r.key}`}
                          className={`group relative flex items-center gap-2 overflow-hidden rounded-xl px-2.5 py-2 text-sm transition-colors ${r.selected ? "bg-accent text-white shadow-sm" : "hover:bg-surface-2/80"}`}
                        >
                          {!r.selected && (
                            <motion.span
                              aria-hidden
                              className="absolute inset-y-0 left-0 rounded-xl"
                              style={{ background: "color-mix(in srgb, var(--tone-blue) var(--bar-mix), transparent)" }}
                              initial={reduce ? false : { width: 0 }}
                              animate={{ width: `${Math.max(1, share * 100)}%` }}
                              transition={reduce ? { duration: 0 } : { ...SPRING, delay: Math.min(j, 8) * 0.02 }}
                            />
                          )}
                          <span className={`relative shrink-0 [&>svg]:size-[13px] ${r.selected ? "text-white" : "text-muted"}`}>{i === 0 ? <EnterIcon /> : <FileIcon />}</span>
                          <span className="relative min-w-0 flex-1 truncate font-mono text-[0.8rem]">{r.key}</span>
                          <span className={`tabular relative shrink-0 text-xs font-medium ${r.selected ? "text-white/90" : "text-muted"}`}>{formatRate(share)}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {(col.others > 0 || col.exits !== null) && (
                  <div className="mt-2 space-y-1 border-t border-line pt-2 text-xs text-muted">
                    {col.others > 0 && (
                      <p className="flex items-center gap-2 px-2.5 py-1">
                        <RouteIcon width={13} height={13} className="shrink-0" />
                        <span className="flex-1">Other pages</span>
                        <span className="tabular">{formatRate(col.others / col.total)}</span>
                      </p>
                    )}
                    {col.exits !== null && (
                      <p className="flex items-center gap-2 px-2.5 py-1">
                        <LogoutIcon width={13} height={13} className="shrink-0 text-critical" />
                        <span className="flex-1">Left the site</span>
                        <span className="tabular">{formatRate(col.exits / col.total)}</span>
                      </p>
                    )}
                  </div>
                )}
              </section>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </div>
  );
}
