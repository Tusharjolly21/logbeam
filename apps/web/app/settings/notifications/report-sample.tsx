"use client";

import { motion, useReducedMotion } from "framer-motion";

const TILES = [
  { label: "Visitors", value: "1,204", up: true },
  { label: "Pageviews", value: "3,918", up: true },
  { label: "Bounce rate", value: "41%", up: false },
  { label: "Duration", value: "2m 18s", up: true },
];
const BARS = [1, 0.72, 0.5, 0.34];

/** A small drawing of a report email, so people see what they are turning on. Decorative. */
export function ReportSample() {
  const reduce = useReducedMotion();
  const rise = (i: number) =>
    reduce ? {} : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: { type: "spring" as const, stiffness: 380, damping: 30, delay: 0.05 * i } };
  return (
    <div aria-hidden className="tray p-1.5">
      <div className="tray-body space-y-3 p-3.5">
        <div>
          <div className="text-[0.625rem] font-semibold text-muted">Weekly report · Nov 30 – Dec 6</div>
          <div className="mt-0.5 font-display text-sm font-semibold">acme.com</div>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {TILES.map((t, i) => (
            <motion.div key={t.label} {...rise(i)} className="rounded-[10px] bg-tray p-[3px]">
              <div className="px-1.5 pb-0.5 text-[0.5625rem] font-medium text-muted">{t.label}</div>
              <div className="rounded-[8px] bg-surface-1 px-2 py-1.5">
                <div className="tabular text-[0.8125rem] font-semibold leading-none">{t.value}</div>
                <div className={`mt-1 text-[0.5625rem] font-semibold ${t.up === (t.label !== "Bounce rate") ? "text-good" : "text-critical"}`}>
                  {t.up ? "▲" : "▼"} {[12, 8, 3, 6][i]}%
                </div>
              </div>
            </motion.div>
          ))}
        </div>
        <div className="space-y-1">
          <div className="text-[0.625rem] font-semibold">Top pages</div>
          {BARS.map((w, i) => (
            <div key={i} className="relative h-[18px] overflow-hidden rounded-md">
              <motion.div
                className="absolute inset-y-0 left-0 rounded-md bg-accent/12"
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${w * 100}%` }}
                transition={{ type: "spring", stiffness: 120, damping: 22, delay: 0.25 + 0.06 * i }}
              />
              <div className="relative flex h-full items-center justify-between px-2 text-[0.5625rem]">
                <span className="text-muted">{["/", "/pricing", "/blog/launch", "/docs"][i]}</span>
                <span className="tabular font-semibold">{[612, 441, 305, 208][i]}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
