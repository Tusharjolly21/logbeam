"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import type { Direction } from "@/lib/insights/explain";
import { ArrowRightIcon, SparkleIcon } from "./icons";
import { CountUp } from "./count-up";
import { IconTile } from "./icon-tile";

export interface InsightDriver {
  id: string;
  /** "Source", "Entry page", "Country", "Device". */
  kind: string;
  label: string;
  mark: ReactNode;
  current: number;
  previous: number;
  delta: number;
  /** "New source", "Gone quiet": shown on the tile when set. */
  badge: string | null;
  /** "Landed on /pricing": the lead source's landing page. */
  detail: string | null;
  /** Filters the dashboard by this value. */
  href: string;
}

export interface InsightViewProps {
  direction: Direction;
  headline: string;
  reason: string | null;
  /** "Compared with Nov 1 – Nov 30". */
  comparedWith: string;
  drivers: InsightDriver[];
}

const num = (n: number) => Math.round(n).toLocaleString("en-US");
const LIFT = { type: "spring", stiffness: 420, damping: 30 } as const;

/**
 * The "Why did it change?" card. Entrances are CSS (anim-rise on a sampled spring), so the first paint
 * already holds the final text and numbers and nothing is missing without JavaScript; the before and after
 * bars grow on the same spring, staggered per tile. Tiles lift on hover and press in on tap. All of it stops
 * under reduced motion.
 */
export function ChangeInsightView({ direction, headline, reason, comparedWith, drivers }: InsightViewProps) {
  const reduce = useReducedMotion();
  const tone = direction === "flat" ? undefined : direction === "up" ? "text-good" : "text-critical";

  return (
    <section aria-labelledby="why-title" className="card relative overflow-hidden p-5">
      {/* The signature move: one beam sweeps across the card as it arrives, the logo's beam in the interface. */}
      {direction !== "flat" && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--accent)_9%,transparent),transparent)] anim-beam" />
      )}
      <div className={`relative grid gap-5 ${drivers.length > 0 ? "lg:grid-cols-[minmax(0,1fr)_auto]" : ""}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h2 id="why-title" className="flex items-center gap-2.5 font-display text-base font-semibold tracking-tight">
              <IconTile size="sm" tone="accent">
                <SparkleIcon />
              </IconTile>
              Why did it change?
            </h2>
          </div>
          <p className={`anim-rise mt-3 font-display text-lg font-semibold leading-snug tracking-tight ${tone ?? ""}`}>{headline}</p>
          {reason && (
            <p className="anim-rise mt-1.5 text-sm leading-relaxed text-ink/80" style={{ ["--delay" as string]: "90ms" }}>
              {reason}
            </p>
          )}
          <p className="mt-3 text-xs text-muted">{comparedWith}</p>
        </div>

        {drivers.length > 0 && (
          <ul className="flex min-w-0 flex-col gap-3 sm:flex-row" aria-label="What drove the change">
            {drivers.map((d, i) => {
              const max = Math.max(d.current, d.previous, 1);
              const delay = `${160 + i * 90}ms`;
              return (
                <li key={d.id} className="anim-rise min-w-0 sm:w-56" style={{ ["--delay" as string]: delay }}>
                  <motion.div className="h-full" {...(reduce ? {} : { whileHover: { y: -3 }, whileTap: { scale: 0.98 }, transition: LIFT })}>
                    <Link href={d.href} className="tray group flex h-full flex-col" title={`Filter the dashboard by ${d.label}`}>
                      <span className="flex items-center justify-between gap-2 px-3 pb-1.5 pt-1 text-xs font-medium text-muted">
                        {d.kind}
                        {d.badge && <span className="rounded-full bg-accent/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-accent">{d.badge}</span>}
                      </span>
                      <span className="tray-body flex flex-1 flex-col gap-2.5 px-3.5 py-3">
                        <span className="flex min-w-0 items-start gap-2">
                          {d.mark}
                          <span className="line-clamp-2 text-sm font-medium leading-snug [overflow-wrap:anywhere]">{d.label}</span>
                        </span>
                        <span className={`tabular font-display text-xl font-semibold leading-none tracking-tight ${d.delta >= 0 ? "text-good" : "text-critical"}`}>
                          {d.delta >= 0 ? "+" : "−"}
                          <CountUp value={Math.abs(d.delta)} format={num} />
                        </span>
                        {/* Before and after on one scale, so the jump is seen before it is read. */}
                        <span className="space-y-1" aria-label={`${num(d.previous)} visitors before, ${num(d.current)} now`}>
                          <Bar value={d.previous} max={max} delay={delay} muted label="Before" />
                          <Bar value={d.current} max={max} delay={delay} label="Now" />
                        </span>
                        {d.detail && <span className="line-clamp-2 text-xs text-muted [overflow-wrap:anywhere]">{d.detail}</span>}
                        <span className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-accent opacity-80 transition-opacity group-hover:opacity-100">
                          Filter by this
                          <ArrowRightIcon width={12} height={12} className="transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </span>
                    </Link>
                  </motion.div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function Bar({ value, max, delay, muted = false, label }: { value: number; max: number; delay: string; muted?: boolean; label: string }) {
  return (
    <span aria-hidden className="flex items-center gap-2 text-[11px] text-muted">
      <span className="w-9 shrink-0">{label}</span>
      <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
        <span
          className="anim-bar absolute inset-y-0 left-0 rounded-full"
          style={{ width: `${(value / max) * 100}%`, background: muted ? "var(--border-strong)" : "var(--accent)", animationDelay: delay, animationTimingFunction: "var(--ease-spring)" }}
        />
      </span>
      <span className="tabular w-12 shrink-0 text-right">{num(value)}</span>
    </span>
  );
}
