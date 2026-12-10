"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { Fragment } from "react";
import { formatCount, formatRate } from "@/lib/format";
import { pageLabel } from "@/lib/journeys/page-label";
import { ArrowRightIcon, ChartIcon, LogoutIcon, RouteIcon } from "./icons";

export interface ExplorerColumnView {
  /** Stable per position and prefix, so a column re-animates only when what it follows changes. */
  id: string;
  title: string;
  total: number;
  /** `report`: the page's own report, offered under the picked page. */
  rows: { key: string; sessions: number; selected: boolean; href: string; report?: string }[];
  exits: number | null;
  others: number;
}

const SPRING = { type: "spring", stiffness: 420, damping: 36, mass: 0.8 } as const;

/**
 * The journeys explorer: one column per step, side by side across the card. Picking a page opens a
 * column of what people did next; picking it again closes the columns after it. Until a page is
 * picked, a dashed column says what picking does. Pages read as names ("Home page") in normal type,
 * wrapping instead of being cut off, with the visit count and share beside each.
 */
export function JourneyExplorer({ columns }: { columns: ExplorerColumnView[] }) {
  const reduce = useReducedMotion();
  const last = columns[columns.length - 1];
  const canGoOn = !!last && last.rows.length > 0 && !last.rows.some((r) => r.selected);
  const slots = columns.length + (canGoOn ? 1 : 0);
  return (
    <div className="-mx-5 overflow-x-auto px-5 pb-2 [scrollbar-width:thin]">
      <ol className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.max(3, slots)}, minmax(15.5rem, 1fr))` }}>
        <AnimatePresence initial={false} mode="popLayout">
          {columns.map((col, i) => (
            <motion.li
              key={col.id}
              layout={!reduce}
              initial={reduce ? false : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, x: -12, transition: { duration: 0.15 } }}
              transition={SPRING}
              className="min-w-0"
            >
              <section aria-label={col.title} className="inset flex h-full flex-col rounded-2xl p-3">
                <header className="mb-2.5 flex items-center gap-2 px-1">
                  <span className="tabular flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--surface-1)] text-[0.7rem] font-semibold text-ink ring-1 ring-line">{i + 1}</span>
                  <h3 className="flex-1 truncate text-sm font-semibold">{col.title}</h3>
                  <span className="tabular shrink-0 text-xs text-muted">{formatCount(col.total)} visits</span>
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
                          title={r.selected ? `Close the steps after ${pageLabel(r.key)}` : `See where people went after ${pageLabel(r.key)}`}
                          className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors ${r.selected ? "bg-accent text-white shadow-sm" : "hover:bg-surface-2/80"}`}
                        >
                          <span className="relative min-w-0 flex-1">
                            <span className="line-clamp-2 text-sm font-medium leading-snug">
                              <PageName path={r.key} />
                            </span>
                            {!r.selected && (
                              <span aria-hidden className="mt-1.5 block h-1 overflow-hidden rounded-full bg-[var(--bar-fill)]">
                                <motion.span
                                  className="block h-full rounded-full bg-[var(--text-secondary)] opacity-45"
                                  initial={reduce ? false : { width: 0 }}
                                  animate={{ width: `${Math.max(2, share * 100)}%` }}
                                  transition={reduce ? { duration: 0 } : { ...SPRING, delay: Math.min(j, 8) * 0.02 }}
                                />
                              </span>
                            )}
                          </span>
                          <span className="relative flex shrink-0 flex-col items-end leading-tight">
                            <span className={`tabular text-sm font-medium ${r.selected ? "text-white" : "text-ink"}`}>{formatCount(r.sessions)}</span>
                            <span className={`tabular text-[0.7rem] ${r.selected ? "text-white/80" : "text-muted"}`}>{formatRate(share)}</span>
                          </span>
                        </Link>
                        {r.selected && r.report && (
                          <Link
                            href={r.report}
                            className="mt-1 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.8125rem] font-medium text-muted transition-colors hover:bg-surface-2/80 hover:text-ink [&>svg]:size-[13px]"
                          >
                            <ChartIcon />
                            Open this page&apos;s report
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {(col.others > 0 || col.exits !== null) && (
                  <div className="mt-auto space-y-0.5 border-t border-line pt-2 text-[0.8125rem] text-muted [&:not(:first-child)]:mt-2">
                    {col.others > 0 && (
                      <p className="flex items-center gap-2 px-3 py-1">
                        <RouteIcon width={14} height={14} className="shrink-0" />
                        <span className="flex-1">Other pages</span>
                        <span className="tabular">{formatRate(col.others / col.total)}</span>
                      </p>
                    )}
                    {col.exits !== null && (
                      <p className="flex items-center gap-2 px-3 py-1">
                        <LogoutIcon width={14} height={14} className="shrink-0" />
                        <span className="flex-1">Left the site</span>
                        <span className="tabular">{formatRate(col.exits / col.total)}</span>
                      </p>
                    )}
                  </div>
                )}
              </section>
            </motion.li>
          ))}
          {canGoOn && (
            <motion.li key="next" layout={!reduce} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} className="min-w-0">
              <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line px-6 text-center">
                <ArrowRightIcon width={18} height={18} className="text-muted" aria-hidden />
                <p className="text-sm font-medium">Pick a page</p>
                <p className="max-w-[15rem] text-[0.8125rem] leading-relaxed text-muted">to see where people went next.</p>
              </div>
            </motion.li>
          )}
        </AnimatePresence>
      </ol>
    </div>
  );
}

/** A page's name that may wrap after a slash or a dash, never in the middle of a word. */
export function PageName({ path }: { path: string }) {
  const parts = pageLabel(path).split(/(?<=[/-])/);
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          {part}
        </Fragment>
      ))}
    </>
  );
}
