"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { MARK } from "@/lib/brand/brand";
import type { BrandId } from "@/lib/icons/brands";
import { BrandMark } from "./brand-chip";
import { CountUp } from "./count-up";
import { GlobeIcon } from "./icons";
import { VisitorAvatar } from "./visitor-avatar";

interface Visit {
  name: string;
  place: string;
  page: string;
  source: BrandId;
  sourceLabel: string;
}

/** Sample visits for the sign-in screen. Invented, and labelled as a sample on screen. */
const VISITS: readonly Visit[] = [
  { name: "Teal Otter", place: "Berlin", page: "/pricing", source: "hackernews", sourceLabel: "Hacker News" },
  { name: "Amber Fox", place: "Austin", page: "/blog/launch", source: "x", sourceLabel: "X" },
  { name: "Quiet Heron", place: "Bengaluru", page: "/docs/install", source: "google", sourceLabel: "Google" },
  { name: "Swift Lynx", place: "Toronto", page: "/features", source: "chatgpt", sourceLabel: "ChatGPT" },
  { name: "Bold Crane", place: "Lisbon", page: "/changelog", source: "github", sourceLabel: "GitHub" },
  { name: "Calm Panda", place: "Tokyo", page: "/pricing", source: "producthunt", sourceLabel: "Product Hunt" },
  { name: "Brave Wren", place: "London", page: "/signup", source: "claude", sourceLabel: "Claude" },
  { name: "Lucky Mole", place: "São Paulo", page: "/blog/privacy", source: "reddit", sourceLabel: "Reddit" },
];

/** Visitors per hour so far today: the sparkline. */
const HOURS = [38, 31, 27, 24, 29, 41, 63, 88, 104, 121, 117, 132, 140, 151, 138, 162, 171, 188, 176, 194];
const FEED_ROWS = 3;
const TICK_MS = 2800;
const NUMBER = new Intl.NumberFormat("en");
const SPRING = { type: "spring", stiffness: 260, damping: 26, mass: 0.8 } as const;

function sparkPath(values: readonly number[], w: number, h: number) {
  const max = Math.max(...values);
  const step = w / (values.length - 1);
  const pts = values.map((v, i) => [i * step, h - (v / max) * (h - 6) - 3] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  return { line, area: `${line}L${w} ${h}L0 ${h}Z`, end: pts[pts.length - 1]! };
}

/**
 * The left half of the sign-in screens: LogBeam's half-sun rising behind a live dashboard card. New
 * visits arrive in the card every few seconds and the day's count springs up with them; Claude
 * answers a question about it underneath. Sample data, decorative (hidden from screen readers).
 * Server-rendered in its first state, so it reads complete without JavaScript; people who ask for
 * reduced motion get the still picture.
 */
export function AuthScene() {
  const reduce = useReducedMotion();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") setTick((t) => t + 1);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [reduce]);

  const feed = Array.from({ length: FEED_ROWS }, (_, i) => {
    const n = tick + FEED_ROWS - 1 - i;
    return { key: n, visit: VISITS[n % VISITS.length]! };
  });
  const spark = sparkPath(HOURS, 132, 44);
  const online = 37 + ((tick * 7) % 5) - 2;

  return (
    <div aria-hidden className="relative">
      {/* The live card. */}
      <div className="anim-rise relative mr-16 rounded-[22px] border border-line bg-surface-1/85 p-5 shadow-[var(--shadow-pop)] backdrop-blur-xl [--delay:260ms]">
        <div className="flex items-center gap-2 text-sm">
          <span className="flex size-6 items-center justify-center rounded-md bg-surface-2 text-muted">
            <GlobeIcon width={13} height={13} />
          </span>
          <span className="font-medium">acme.dev</span>
          <span className="text-xs text-muted">Sample data</span>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--good)_12%,transparent)] px-2 py-0.5 text-xs font-medium text-good">
            <span className="relative flex size-1.5">
              <span className="live-ping absolute inset-0 rounded-full bg-good" />
              <span className="relative size-1.5 rounded-full bg-good" />
            </span>
            <CountUp value={online} format={(n) => `${n} online`} />
          </span>
        </div>

        <div className="mt-4 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs text-muted">Visitors today</p>
            <p className="mt-0.5 font-display text-[2rem] font-semibold leading-none tracking-tight tabular-nums">
              <CountUp value={2481 + tick} format={(n) => NUMBER.format(n)} />
            </p>
            <p className="mt-1.5 text-xs font-medium text-good">+38% on last Tuesday</p>
          </div>
          <svg viewBox="0 0 132 44" className="h-11 w-[132px] overflow-visible">
            <defs>
              <linearGradient id="auth-spark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--accent)" stopOpacity="0.25" />
                <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={spark.area} fill="url(#auth-spark)" className="anim-fade" />
            <path d={spark.line} pathLength={1} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="anim-line" />
            <circle cx={spark.end[0]} cy={spark.end[1]} r="6" fill="var(--accent)" className="live-ping" style={{ transformOrigin: `${spark.end[0]}px ${spark.end[1]}px` }} />
            <circle cx={spark.end[0]} cy={spark.end[1]} r="3" fill="var(--accent)" stroke="var(--surface-1)" strokeWidth="1.5" />
          </svg>
        </div>

        <div className="mt-4 border-t border-line pt-2">
          <ul className="relative">
            <AnimatePresence initial={false} mode="popLayout">
              {feed.map(({ key, visit }, i) => (
                <motion.li
                  key={key}
                  layout
                  initial={{ opacity: 0, y: -14, scale: 0.98 }}
                  animate={{ opacity: i === FEED_ROWS - 1 ? 0.55 : 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, transition: { duration: 0.2 } }}
                  transition={SPRING}
                  className="flex items-center gap-3 py-2"
                >
                  <VisitorAvatar label={visit.name} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{visit.place}</span>
                    <span className="block truncate text-xs text-muted">{visit.page}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2 py-1 text-xs">
                    <BrandMark id={visit.source} size={13} />
                    {visit.sourceLabel}
                  </span>
                  <span className="w-9 shrink-0 text-right text-xs text-muted">{i === 0 ? "now" : `${i * 3}s`}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      </div>

      {/* Claude, answering from the same numbers. */}
      <div className="anim-rise relative -mt-8 ml-auto -mr-2 max-w-[19rem] rounded-[18px] rounded-tl-md border border-line bg-surface-1 p-3.5 shadow-[var(--shadow-pop)] [--delay:700ms]">
        <p className="text-xs text-muted">How did launch week go?</p>
        <div className="mt-2 flex gap-2.5">
          <span className="mt-0.5 shrink-0">
            <BrandMark id="claude" size={16} />
          </span>
          <p className="text-[13px] leading-snug">Visitors are up 38% on last week. Most new ones came from Hacker News and went straight to /pricing.</p>
        </div>
      </div>
    </div>
  );
}

/**
 * The logo's half-sun, very large and faint, rising from the bottom edge of the panel behind the
 * scene. Its beams trail off past the right edge. Decorative.
 */
export function AuthSun() {
  return (
    <div aria-hidden className="anim-rise pointer-events-none absolute -right-[22%] bottom-0 w-[92%] [--delay:120ms]">
      <div className="absolute inset-x-[5%] -bottom-1/4 top-0 rounded-[50%] opacity-80 blur-3xl" style={{ background: "radial-gradient(closest-side, var(--accent-wash), transparent)" }} />
      <svg viewBox={`0 0 ${MARK.width} ${MARK.height}`} className="relative block w-full">
        <defs>
          <linearGradient id="auth-sun" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.2" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0.03" />
          </linearGradient>
        </defs>
        <path d={MARK.path} fill="url(#auth-sun)" />
      </svg>
    </div>
  );
}
