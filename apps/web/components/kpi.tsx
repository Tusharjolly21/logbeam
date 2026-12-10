"use client";

import { motion, useReducedMotion } from "framer-motion";
import { createContext, useContext, type ReactNode } from "react";
import { ArrowDownIcon, ArrowUpIcon } from "./icons";

/** Change against the previous period as a small coloured figure. `lowerIsBetter` flips which direction is green. */
export function Delta({ change, lowerIsBetter = false }: { change: number; lowerIsBetter?: boolean }) {
  const good = lowerIsBetter ? change <= 0 : change >= 0;
  const Arrow = change >= 0 ? ArrowUpIcon : ArrowDownIcon;
  return (
    <span className={`tabular inline-flex items-center gap-0.5 text-xs font-medium ${good ? "text-good" : "text-critical"}`}>
      <Arrow width={11} height={11} strokeWidth={2} />
      {Math.abs(change)}%
    </span>
  );
}

interface KpiProps {
  label: string;
  /** A small line icon before the label. */
  icon?: ReactNode;
  /** May be a count-up. */
  value: ReactNode;
  change: number | null;
  /** The previous period's figure, shown after the change while comparing ("vs 1,204"). */
  before?: string | null;
  hint?: string;
  lowerIsBetter?: boolean;
  /** Makes the figure a toggle (the chart metric). `active` then marks it. */
  onSelect?: () => void;
  active?: boolean;
  /** card: a figure on its own card. cell: a figure inside a KpiStrip, which draws the card and the dividers. Inside a KpiStrip the default is cell. */
  variant?: "card" | "cell";
}

/**
 * One headline number: a quiet label with its icon, the figure in a medium weight, and its change
 * against the previous period. Figures that can be selected mark the chosen one with a thin
 * accent rule, which slides between them.
 */
export function Kpi({ label, icon, value, change, before = null, hint, lowerIsBetter = false, onSelect, active = false, variant: asked }: KpiProps) {
  const reduce = useReducedMotion();
  const inStrip = useContext(InStrip);
  const variant = asked ?? (inStrip ? "cell" : "card");
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted [&>svg]:size-[13px] [&>svg]:shrink-0">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span className="tabular mt-2.5 truncate text-[1.5rem] font-medium leading-none tracking-[-0.02em] text-ink">{value}</span>
      <span className="mt-1.5 flex h-4 min-w-0 items-center gap-1.5">
        {change !== null && <Delta change={change} lowerIsBetter={lowerIsBetter} />}
        {before !== null && (
          <span className="tabular truncate text-xs text-muted" title="The same figure in the previous period">
            vs {before}
          </span>
        )}
      </span>
      {active && <motion.span layoutId="kpi-active" aria-hidden className="absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-accent" transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 40 }} />}
    </>
  );
  const box = `relative flex min-w-0 flex-col text-left ${variant === "card" ? "card px-4 py-3.5" : "bg-surface-1 px-4 py-4 sm:px-5"}`;
  if (onSelect)
    return (
      <button type="button" aria-pressed={active} onClick={onSelect} title={hint} className={`${box} transition-colors ${active ? "!bg-surface-2" : "hover:!bg-surface-2"}`}>
        {body}
      </button>
    );
  return (
    <div title={hint} className={box}>
      {body}
    </div>
  );
}

/** Set by KpiStrip, so the figures inside it draw as cells without each one saying so. */
const InStrip = createContext(false);

const LG = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" } as const;
const SM = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4", 5: "sm:grid-cols-5", 6: "sm:grid-cols-6" } as const;

/**
 * A row of figures divided by hairlines. Inside a card (the chart card of Overview and a goal) it sits on top
 * with a rule under it; `standalone` makes it its own card, for pages whose figures stand above the content.
 * Two per row on phones. With `stack` (for an odd count) they stack on phones and sit in one row from `sm`.
 */
export function KpiStrip({ children, columns, standalone = false, stack = false, className = "" }: { children: ReactNode; /** Figures per row from `lg` up. */ columns: 2 | 3 | 4 | 5 | 6; standalone?: boolean; stack?: boolean; className?: string }) {
  const base = stack ? `grid-cols-1 ${SM[columns]}` : "grid-cols-2";
  const grid = `grid gap-px bg-[var(--border)] ${base} ${LG[columns]}`;
  return (
    <InStrip.Provider value>
      {standalone ? (
        <div className={`card overflow-hidden ${className}`}>
          <div className={grid}>{children}</div>
        </div>
      ) : (
        <div className={`${grid} border-b border-line ${className}`}>{children}</div>
      )}
    </InStrip.Provider>
  );
}
