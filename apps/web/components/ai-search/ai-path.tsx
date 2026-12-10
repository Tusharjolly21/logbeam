"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { CountUp } from "../count-up";
import { Delta } from "../kpi";
import { IconTile } from "../icon-tile";
import type { Tone } from "@/lib/dashboard/marks";

export interface PathStep {
  key: string;
  label: string;
  caption: string;
  icon: ReactNode;
  tone: Tone | "accent";
  /** Null when the step is not tracked (no crawler reports): shown as a dash, not a zero. */
  value: number | null;
  /** Percent change against the previous period, null when there was none. */
  change: number | null;
}

const num = (n: number) => Math.round(n).toLocaleString("en-US");
const SPRING = { type: "spring", stiffness: 90, damping: 20, mass: 0.9 } as const;

/**
 * The three steps of being found through AI as one row: crawled, read live while answering, visited. Between the
 * steps a beam draws itself from left to right (pathLength on a spring) and a pulse travels along it once, so the
 * row reads as a flow before its numbers are read. The text is server rendered with final values; only the beams
 * animate, and not at all under reduced motion.
 */
export function AiPath({ steps, links }: { steps: PathStep[]; links: (string | null)[] }) {
  const reduce = useReducedMotion();
  return (
    <ol className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] md:items-stretch" aria-label="How AI finds this site">
      {steps.map((s, i) => (
        <li key={s.key} className="contents">
          <div className="tray flex min-w-0 flex-col">
            <div className="flex items-center justify-between gap-2 px-3 pb-1.5 pt-1 text-xs font-medium text-muted">
              <span>
                Step {i + 1} · {s.label}
              </span>
            </div>
            <div className="tray-body flex flex-1 flex-col gap-2 px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <IconTile size="sm" tone={s.tone}>
                  {s.icon}
                </IconTile>
                <span className="tabular font-display text-[1.75rem] font-semibold leading-none tracking-tight">
                  {s.value === null ? <span className="text-muted">–</span> : <CountUp value={s.value} format={num} />}
                </span>
                {s.value === null && <span className="text-xs font-medium text-muted">Not tracked</span>}
                {s.change !== null && <Delta change={s.change} />}
              </div>
              <p className="text-xs leading-relaxed text-muted">{s.caption}</p>
            </div>
          </div>
          {i < steps.length - 1 && <Beam label={links[i] ?? null} delay={0.25 + i * 0.35} reduce={!!reduce} />}
        </li>
      ))}
    </ol>
  );
}

function Beam({ label, delay, reduce }: { label: string | null; delay: number; reduce: boolean }) {
  return (
    <div aria-hidden={label === null} className="flex flex-col items-center justify-center md:w-24">
      {/* Down on phones, where the steps stack; across on wider screens. */}
      <BeamSvg vertical delay={delay} reduce={reduce} className="h-14 w-8 md:hidden" />
      <BeamSvg vertical={false} delay={delay} reduce={reduce} className="hidden h-8 w-20 md:block" />
      {label && <span className="tabular mt-1 text-center text-[11px] font-medium text-muted">{label}</span>}
    </div>
  );
}

function BeamSvg({ vertical, delay, reduce, className }: { vertical: boolean; delay: number; reduce: boolean; className: string }) {
  const path = vertical ? "M20 4 C 20 34, 20 46, 20 74" : "M4 20 C 34 20, 46 20, 76 20";
  const head = vertical ? "M14 68 L20 75 L26 68" : "M70 14 L77 20 L70 26";
  const travel = vertical ? { initial: { cy: 4, cx: 20, opacity: 0 }, animate: { cy: [4, 74], opacity: [0, 1, 0] } } : { initial: { cx: 4, cy: 20, opacity: 0 }, animate: { cx: [4, 76], opacity: [0, 1, 0] } };
  return (
    <svg viewBox={vertical ? "0 0 40 80" : "0 0 80 40"} className={`text-accent ${className}`}>
      <path d={path} fill="none" stroke="var(--border)" strokeWidth={2} strokeLinecap="round" />
      <motion.path d={path} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ ...SPRING, delay }} />
      {!reduce && <motion.circle r={3.2} fill="currentColor" initial={travel.initial} animate={travel.animate} transition={{ duration: 1.1, delay: delay + 0.5, ease: [0.4, 0, 0.2, 1] }} />}
      <path d={head} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
