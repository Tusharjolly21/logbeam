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

const LIFT = { type: "spring", stiffness: 420, damping: 28 } as const;

interface KpiProps {
  label: string;
  /** A small line icon before the label. */
  icon?: ReactNode;
  /** May be a count-up. */
  value: ReactNode;
  change: number | null;
  hint?: string;
  lowerIsBetter?: boolean;
  /** Makes the tile a toggle (the chart metric). `active` then draws the accent ring. */
  onSelect?: () => void;
  active?: boolean;
}

/**
 * One headline number: a grey tray with the label on it and a white card holding the figure and its
 * change against the previous period. Tiles that can be selected lift on hover and press in on tap.
 */
export function Kpi({ label, icon, value, change, hint, lowerIsBetter = false, onSelect, active = false }: KpiProps) {
  const reduce = useReducedMotion();
  const body = (
    <>
      <div className="flex items-center gap-1.5 px-3 pb-1.5 pt-1 text-xs font-medium text-muted [&>svg]:size-[13px]">
        {icon}
        {label}
      </div>
      <div className={`tray-body flex flex-col justify-center gap-1 px-3.5 py-3 transition-shadow ${active ? "!shadow-[0_0_0_1.5px_var(--accent)]" : ""}`}>
        <span className="tabular font-display text-[1.65rem] font-semibold leading-none tracking-tight">{value}</span>
        <span className="h-4">{change !== null && <Delta change={change} lowerIsBetter={lowerIsBetter} />}</span>
      </div>
    </>
  );
  const motionProps = onSelect && !reduce ? { whileHover: { y: -2 }, whileTap: { scale: 0.98 }, transition: LIFT } : {};
  if (onSelect)
    return (
      <motion.button type="button" aria-pressed={active} onClick={onSelect} title={hint} className="tray block min-w-0 text-left" {...motionProps}>
        {body}
      </motion.button>
    );
  return (
    <div title={hint} className="tray min-w-0">
      {body}
    </div>
  );
}
