"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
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
  hint?: string;
  lowerIsBetter?: boolean;
  /** Makes the figure a toggle (the chart metric). `active` then marks it. */
  onSelect?: () => void;
  active?: boolean;
  /** card: a figure on its own card. cell: a figure inside a KpiStrip, which draws the card and the dividers. */
  variant?: "card" | "cell";
}

/**
 * One headline number: a quiet label with its icon, the figure in a medium weight, and its change
 * against the previous period. Figures that can be selected mark the chosen one with a thin
 * accent rule, which slides between them.
 */
export function Kpi({ label, icon, value, change, hint, lowerIsBetter = false, onSelect, active = false, variant = "card" }: KpiProps) {
  const reduce = useReducedMotion();
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted [&>svg]:size-[13px] [&>svg]:shrink-0">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span className="tabular mt-2.5 truncate text-[1.5rem] font-medium leading-none tracking-[-0.02em] text-ink">{value}</span>
      <span className="mt-1.5 h-4">{change !== null && <Delta change={change} lowerIsBetter={lowerIsBetter} />}</span>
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

/** A row of figures on one card, divided by hairlines. Two per row on phones. */
export function KpiStrip({ children, columns }: { children: ReactNode; /** Figures per row from `lg` up. */ columns: 3 | 4 | 5 | 6 }) {
  const lg = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" }[columns];
  return <div className={`grid grid-cols-2 gap-px border-b border-line bg-[var(--border)] ${lg}`}>{children}</div>;
}
