"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { formatCount, formatMoney } from "@/lib/format";
import { CountUp } from "../count-up";

export interface LaunchNumber {
  key: string;
  label: string;
  icon: ReactNode;
  value: number;
  kind: "count" | "times" | "money";
  /** For money. */
  currency?: string;
  /** Small line under the figure: "65% of visitors", "Peak 3 PM". */
  note?: string;
  /** The headline figure: a soft accent glow. */
  hero?: boolean;
}

const fmt = (n: NumberInput) => (n.kind === "times" ? (v: number) => `${(v / 10).toFixed(1)}×` : n.kind === "money" ? (v: number) => formatMoney(v, n.currency ?? "USD") : formatCount);
type NumberInput = Pick<LaunchNumber, "kind" | "currency">;

const SPRING = { type: "spring", stiffness: 260, damping: 24, mass: 0.8 } as const;

/**
 * The room's headline numbers as tray tiles that rise in one after another, then spring to new values on every
 * refresh. "Times" values arrive multiplied by ten so the count-up can stay on whole numbers.
 */
export function LaunchNumbers({ items }: { items: LaunchNumber[] }) {
  const reduce = useReducedMotion();
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((n, i) => (
        <motion.div
          key={n.key}
          initial={reduce ? false : { opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ ...SPRING, delay: reduce ? 0 : 0.06 * i }}
          whileHover={reduce ? undefined : { y: -2 }}
          className={`tray min-w-0 ${n.hero ? "relative overflow-hidden" : ""}`}
        >
          <div className="flex items-center gap-1.5 px-3 pb-1.5 pt-1 text-xs font-medium text-muted [&>svg]:size-[13px]">
            {n.icon}
            <span className="truncate">{n.label}</span>
          </div>
          <div className={`tray-body flex flex-col justify-center gap-1 px-3.5 py-3 ${n.hero ? "bg-[radial-gradient(120%_120%_at_0%_0%,color-mix(in_srgb,var(--accent)_10%,transparent),transparent_60%)]" : ""}`}>
            <span className="tabular font-display text-[1.65rem] font-semibold leading-none tracking-tight">
              <CountUp value={n.kind === "times" ? Math.round(n.value * 10) : n.value} format={fmt(n)} />
            </span>
            <span className="h-4 truncate text-xs text-muted">{n.note}</span>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
