"use client";

import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { BrandId } from "@/lib/icons/brands";
import { AI_CLIENTS, PRIVACY_POINTS } from "@/lib/marketing/content";
import { Avatar } from "../avatar";
import { BrandChip } from "../brand-chip";
import { GlobeIcon } from "../icons";
import { BrandGlyph } from "../row-glyph";
import { useOnScreen, useTicker } from "./reveal";

const POP = { type: "spring", stiffness: 520, damping: 34 } as const;
const GROW = { type: "spring", stiffness: 90, damping: 18 } as const;

function SourceGlyph({ brand }: { brand: BrandId | null }) {
  return brand ? <BrandGlyph id={brand} /> : <GlobeIcon width={16} height={16} className="shrink-0 text-muted" />;
}

/* ---------------------------------------------------------------- Realtime */

interface FeedItem {
  who: string;
  place: string;
  what: string;
  kind: "view" | "event" | "purchase";
  brand: BrandId | null;
}

const FEED: readonly FeedItem[] = [
  { who: "maple-otter", place: "Berlin", what: "/pricing", kind: "view", brand: "google" },
  { who: "quiet-heron", place: "Austin", what: "signup_completed", kind: "event", brand: "chatgpt" },
  { who: "amber-fox", place: "Bengaluru", what: "checkout_completed", kind: "event", brand: "hackernews" },
  { who: "lunar-moth", place: "Toronto", what: "/docs/install", kind: "view", brand: "github" },
  { who: "brisk-lynx", place: "London", what: "/blog/cookieless-analytics", kind: "view", brand: "x" },
  { who: "coral-wren", place: "São Paulo", what: "trial_started", kind: "event", brand: null },
  { who: "tidal-crane", place: "Tokyo", what: "/", kind: "view", brand: "google" },
  { who: "ember-yak", place: "Paris", what: "invite_sent", kind: "event", brand: "claude" },
];

const KIND: Record<FeedItem["kind"], { label: string; tone: string }> = {
  view: { label: "Pageview", tone: "var(--tone-blue)" },
  event: { label: "Event", tone: "var(--tone-purple)" },
  purchase: { label: "Purchase", tone: "var(--tone-green)" },
};

/** A status pill with a dot, as the stage column of a CRM shows it. */
export function DotPill({ label, tone }: { label: string; tone: string }) {
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium"
      style={{ color: tone, background: `color-mix(in srgb, ${tone} 12%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${tone} 22%, transparent)` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: tone }} aria-hidden />
      {label}
    </span>
  );
}

/** A realtime feed: a new visitor action springs in at the top every couple of seconds while on screen, and a per-minute bar strip scrolls along. */
export function RealtimeVisual() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const on = useOnScreen(ref) && !reduce;
  const [head, setHead] = useState(4);
  const [bars, setBars] = useState(() => Array.from({ length: 28 }, (_, i) => 30 + ((i * 37) % 50)));

  useTicker(on, 2200, () => {
    setHead((h) => h + 1);
    setBars((b) => [...b.slice(1), 25 + Math.round(Math.random() * 65)]);
  });

  const rows = Array.from({ length: 4 }, (_, i) => ({ id: head - i, item: FEED[(head - i) % FEED.length]! }));
  return (
    <div ref={ref} className="mt-6">
      <div className="flex items-end justify-between gap-4">
        <div className="shrink-0">
          <div className="text-xs font-medium text-muted">Visitors right now</div>
          <div className="tabular font-display text-3xl font-semibold tracking-tight">41</div>
        </div>
        <div className="flex h-10 min-w-0 items-end justify-end gap-[3px] overflow-hidden" aria-hidden>
          {bars.map((h, i) => (
            <motion.span
              key={i}
              className="w-1.5 shrink-0 rounded-full bg-accent"
              initial={false}
              animate={{ height: `${h}%`, opacity: 0.35 + (i / bars.length) * 0.65 }}
              transition={GROW}
            />
          ))}
        </div>
      </div>
      <ul className="tray mt-4 !p-1.5" aria-label="Recent activity, sample data">
        <AnimatePresence initial={false} mode="popLayout">
          {rows.map(({ id, item }, i) => (
            <motion.li
              key={id}
              layout
              initial={{ opacity: 0, y: -14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
              transition={POP}
              className={`flex items-center gap-3 bg-surface-1 px-3 py-2.5 text-sm ${i === 0 ? "rounded-t-[14px]" : "border-t border-line"} ${i === rows.length - 1 ? "rounded-b-[14px]" : ""}`}
            >
              <Avatar seed={item.who} size={26} />
              <div className="min-w-0 flex-1">
                <div className={`truncate ${item.kind === "purchase" ? "font-semibold" : ""}`}>{item.what}</div>
                <div className="truncate text-xs text-muted">{item.place}</div>
              </div>
              <span className="hidden sm:inline-flex">
                <DotPill {...KIND[item.kind]} />
              </span>
              <SourceGlyph brand={item.brand} />
              <span className="tabular w-12 shrink-0 text-right text-xs text-muted">{i === 0 ? "now" : `${i * 9}s ago`}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- Funnels */

const STEPS = [
  { label: "Viewed pricing", rate: 1 },
  { label: "Started sign-up", rate: 0.46 },
  { label: "Added a site", rate: 0.31 },
  { label: "Paid", rate: 0.12 },
] as const;

/** Funnel steps that grow out one after another when scrolled into view. */
export function FunnelVisual() {
  const ref = useRef<HTMLDivElement>(null);
  const on = useOnScreen(ref, "0px 0px -15% 0px");
  const reduce = useReducedMotion();
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (on) setSeen(true);
  }, [on]);
  const grown = seen || !!reduce;
  return (
    <div ref={ref} className="mt-6 space-y-2.5">
      {STEPS.map((s, i) => (
        <div key={s.label}>
          <div className="mb-1 flex justify-between text-xs">
            <span className="font-medium">{s.label}</span>
            <span className="tabular text-muted">{Math.round(s.rate * 100)}%</span>
          </div>
          <div className="h-7 overflow-hidden rounded-lg bg-tray">
            <motion.div
              className="h-full rounded-lg"
              style={{ background: `color-mix(in srgb, var(--accent) ${90 - i * 18}%, transparent)`, transformOrigin: "left center" }}
              initial={false}
              animate={{ scaleX: grown ? s.rate : 0.02 }}
              transition={{ ...GROW, delay: reduce ? 0 : i * 0.12 }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- Revenue */

const CHANNELS: readonly { label: string; brand: BrandId | null; cents: number }[] = [
  { label: "Google", brand: "google", cents: 421_000 },
  { label: "ChatGPT", brand: "chatgpt", cents: 298_000 },
  { label: "Hacker News", brand: "hackernews", cents: 164_000 },
  { label: "Direct / none", brand: null, cents: 92_000 },
];
const SALES: readonly { amount: string; from: string; brand: BrandId }[] = [
  { amount: "$29", from: "Google", brand: "google" },
  { amount: "$15", from: "ChatGPT", brand: "chatgpt" },
  { amount: "$49", from: "Hacker News", brand: "hackernews" },
];

/** Revenue per channel, with a new sale popping in from the top every few seconds. */
export function RevenueVisual() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const on = useOnScreen(ref) && !reduce;
  const [sale, setSale] = useState(0);
  useTicker(on, 3200, () => setSale((s) => s + 1));
  const max = CHANNELS[0]!.cents;
  const current = SALES[sale % SALES.length]!;
  return (
    <div ref={ref} className="relative mt-6">
      <div className="mb-3 flex h-8 items-center">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={sale}
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={POP}
            className="inline-flex items-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--good)_12%,transparent)] px-3 py-1 text-xs font-medium text-good"
          >
            New purchase <span className="tabular font-semibold">{current.amount}</span>
            <span className="inline-flex items-center gap-1 text-muted">
              from <BrandGlyph id={current.brand} size={13} /> {current.from}
            </span>
          </motion.div>
        </AnimatePresence>
      </div>
      <ul className="space-y-1.5">
        {CHANNELS.map((c) => (
          <li key={c.label} className="relative h-8">
            <div
              className="anim-bar absolute inset-y-0 left-0 rounded-lg"
              style={{ width: `${(c.cents / max) * 100}%`, background: "color-mix(in srgb, var(--tone-green) var(--bar-mix), transparent)" }}
            />
            <div className="relative flex h-8 items-center gap-2 px-2.5 text-sm">
              <SourceGlyph brand={c.brand} />
              <span className="min-w-0 flex-1 truncate">{c.label}</span>
              <span className="tabular font-medium">${(c.cents / 100).toLocaleString("en")}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- AI crawlers */

const BOTS: readonly { name: string; owner: string; brand: BrandId; purpose: string; hits: number }[] = [
  { name: "GPTBot", owner: "OpenAI", brand: "chatgpt", purpose: "Training", hits: 1840 },
  { name: "ClaudeBot", owner: "Anthropic", brand: "anthropic", purpose: "Training", hits: 1320 },
  { name: "PerplexityBot", owner: "Perplexity", brand: "perplexity", purpose: "Indexing", hits: 960 },
  { name: "OAI-SearchBot", owner: "OpenAI", brand: "chatgpt", purpose: "Indexing", hits: 610 },
];

/** AI crawler visits per bot; the counts tick up while on screen. */
export function CrawlerVisual() {
  const ref = useRef<HTMLUListElement>(null);
  const reduce = useReducedMotion();
  const on = useOnScreen(ref) && !reduce;
  const [extra, setExtra] = useState([0, 0, 0, 0]);
  useTicker(on, 1800, () => setExtra((e) => e.map((n, i) => n + Math.round(Math.random() * (6 - i)))));
  const counts = BOTS.map((b, i) => b.hits + extra[i]!);
  const max = Math.max(...counts);
  return (
    <ul ref={ref} className="mt-6 space-y-3">
      {BOTS.map((b, i) => (
        <li key={b.name}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <BrandGlyph id={b.brand} size={15} />
              <span className="truncate">
                <span className="font-medium">{b.name}</span> <span className="text-xs text-muted">{b.owner}</span>
              </span>
            </span>
            <span className="tabular text-xs text-muted">{counts[i]!.toLocaleString("en")}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-tray">
            <motion.div
              className="h-full rounded-full"
              style={{ background: "var(--tone-orange)", transformOrigin: "left center" }}
              initial={false}
              animate={{ scaleX: counts[i]! / max }}
              transition={GROW}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ---------------------------------------------------------------- Ask your AI */

const QA = [
  {
    q: "Which source brought the most paying customers last month?",
    a: "Google: 41 customers and $3,120, then ChatGPT with 23 and $1,840. ChatGPT converts best, at 4.1% of visitors.",
  },
  {
    q: "Why did signups drop on Tuesday?",
    a: "Visitors were normal, but the sign-up step of your funnel fell from 46% to 29% after 2 PM, right after the /pricing change.",
  },
] as const;

/** A chat with an assistant connected over MCP. The answer types itself out, then the next question follows. */
export function AskAiVisual() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const on = useOnScreen(ref) && !reduce;
  const [turn, setTurn] = useState(0);
  // Starts complete, so the first paint (and a page without JavaScript) shows the whole answer.
  const chars = useMotionValue<number>(QA[0].a.length);
  const { q, a } = QA[turn % QA.length]!;
  const typed = useTransform(chars, (n) => a.slice(0, Math.round(n)));

  useEffect(() => {
    // Off screen (or reduced motion) the answer is simply complete; typing only plays while watched.
    if (!on) {
      chars.set(a.length);
      return;
    }
    chars.set(0);
    const controls = animate(chars, a.length, { duration: a.length / 55, ease: "linear", delay: 0.9 });
    return () => controls.stop();
  }, [on, a, chars]);
  useTicker(on, 7600, () => setTurn((t) => t + 1));

  return (
    <div ref={ref} className="mt-6 space-y-3 text-sm" aria-label="Example conversation with an AI assistant">
      <div className="flex flex-wrap items-center gap-2 pb-1 text-xs text-muted">
        Works with
        {AI_CLIENTS.map((c) => (
          <BrandChip key={c.label} id={c.id} label={c.label} />
        ))}
      </div>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={`q${turn}`}
          initial={{ opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          transition={POP}
          className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3.5 py-2.5 text-white"
        >
          {q}
        </motion.div>
      </AnimatePresence>
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-tray">
          <BrandGlyph id="claude" />
        </span>
        <div className="min-h-[4.5rem] w-full max-w-[85%] rounded-2xl rounded-tl-md bg-tray px-3.5 py-2.5 leading-relaxed">
          {reduce ? a : <motion.span>{typed}</motion.span>}
          <span className="sr-only">{a}</span>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Privacy */

/** The privacy promises, each check drawing itself in turn when scrolled into view. */
export function PrivacyVisual() {
  const ref = useRef<HTMLUListElement>(null);
  const on = useOnScreen(ref, "0px 0px -15% 0px");
  const reduce = useReducedMotion();
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (on) setSeen(true);
  }, [on]);
  const drawn = seen || !!reduce;
  return (
    <div className="mt-6">
      <div className="tray">
        <div className="tray-body grid grid-cols-2 divide-x divide-line py-3 text-center">
          {[
            ["0", "cookies set"],
            ["0", "IPs stored"],
          ].map(([n, label]) => (
            <div key={label}>
              <div className="tabular font-display text-3xl font-semibold tracking-tight">{n}</div>
              <div className="text-xs text-muted">{label}</div>
            </div>
          ))}
        </div>
      </div>
    <ul ref={ref} className="mt-5 space-y-3">
      {PRIVACY_POINTS.map((p, i) => (
        <li key={p} className="flex items-center gap-3 text-sm">
          <motion.span
            className="flex size-6 shrink-0 items-center justify-center rounded-full"
            initial={false}
            animate={{ scale: drawn ? 1 : 0.6, backgroundColor: drawn ? "color-mix(in srgb, var(--good) 16%, transparent)" : "color-mix(in srgb, var(--good) 0%, transparent)" }}
            transition={{ ...POP, delay: reduce ? 0 : i * 0.14 }}
          >
            <svg viewBox="0 0 16 16" width={13} height={13} fill="none" stroke="var(--good)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <motion.path d="m3.5 8.5 3 3 6-7" initial={false} animate={{ pathLength: drawn ? 1 : 0 }} transition={{ duration: reduce ? 0 : 0.45, delay: reduce ? 0 : 0.1 + i * 0.14 }} />
            </svg>
          </motion.span>
          {p}
        </li>
      ))}
    </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- Team and reports */

const TEAM = [
  { seed: "team-owner", name: "Maya", role: "Owner" },
  { seed: "team-admin", name: "Jon", role: "Admin" },
  { seed: "team-viewer", name: "Priya", role: "Viewer" },
] as const;

/** A team list with roles, and the weekly email report that lands in their inboxes. */
export function TeamVisual() {
  return (
    <div className="mt-6 space-y-3">
      <ul className="tray !p-1.5">
        {TEAM.map((m, i) => (
          <li key={m.seed} className={`flex items-center gap-3 bg-surface-1 px-3 py-2 text-sm ${i === 0 ? "rounded-t-[14px]" : "border-t border-line"} ${i === TEAM.length - 1 ? "rounded-b-[14px]" : ""}`}>
            <Avatar seed={m.seed} size={24} />
            <span className="flex-1 font-medium">{m.name}</span>
            <span className="chip">{m.role}</span>
          </li>
        ))}
      </ul>
      <motion.div
        className="card flex items-center gap-3 px-3.5 py-3 text-sm"
        whileHover={{ y: -3, rotate: -0.6 }}
        transition={POP}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
          <svg viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round" aria-hidden>
            <rect x="2" y="3.5" width="12" height="9" rx="1.5" />
            <path d="m2.5 4.5 5.5 4 5.5-4" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">Your week on acme.dev</div>
          <div className="truncate text-xs text-muted">12.4K visitors, up 18%. Top source: Google</div>
        </div>
      </motion.div>
    </div>
  );
}

/* ---------------------------------------------------------------- AI referrals */

const ASSISTANT_VISITS: readonly { name: string; brand: BrandId; visits: number; signups: number }[] = [
  { name: "ChatGPT", brand: "chatgpt", visits: 2140, signups: 88 },
  { name: "Perplexity", brand: "perplexity", visits: 860, signups: 31 },
  { name: "Claude", brand: "claude", visits: 640, signups: 29 },
  { name: "Gemini", brand: "gemini", visits: 410, signups: 12 },
];

/** Visits AI assistants sent, with the signups they led to; the counts tick up while on screen. */
export function AiReferralVisual() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const on = useOnScreen(ref) && !reduce;
  const [extra, setExtra] = useState([0, 0, 0, 0]);
  useTicker(on, 2000, () => setExtra((e) => e.map((n, i) => n + Math.round(Math.random() * (5 - i)))));
  const counts = ASSISTANT_VISITS.map((a, i) => a.visits + extra[i]!);
  const max = Math.max(...counts);
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <div ref={ref} className="mt-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-muted">Visits from AI assistants</div>
          <div className="tabular font-display text-3xl font-semibold tracking-tight">{total.toLocaleString("en")}</div>
        </div>
        <span className="text-xs text-muted">Last 30 days</span>
      </div>
      <ul className="mt-5 space-y-3">
        {ASSISTANT_VISITS.map((a, i) => (
          <li key={a.name}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <BrandGlyph id={a.brand} size={15} />
                <span className="truncate font-medium">{a.name}</span>
              </span>
              <span className="tabular text-xs text-muted">
                {counts[i]!.toLocaleString("en")} visits · {a.signups} signups
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-tray">
              <motion.div
                className="h-full rounded-full"
                style={{ background: "var(--tone-purple)", transformOrigin: "left center" }}
                initial={false}
                animate={{ scaleX: counts[i]! / max }}
                transition={GROW}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- Google search */

const SEARCHES = [
  { q: "cookieless analytics", clicks: 179 },
  { q: "google analytics alternative", clicks: 155 },
  { q: "privacy friendly analytics", clicks: 110 },
] as const;

/** Sample Search Console figures: top searches, and how much of Google's attention sits in AI answers. */
export function GoogleSearchVisual() {
  const max = SEARCHES[0].clicks;
  return (
    <div className="mt-6 grid gap-5 sm:grid-cols-2">
      <ul className="space-y-3" aria-label="Sample searches that showed the site">
        {SEARCHES.map((s) => (
          <li key={s.q}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate">{s.q}</span>
              <span className="tabular text-xs text-muted">{s.clicks} clicks</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-tray">
              <div className="h-full rounded-full bg-accent" style={{ width: `${(s.clicks / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <div className="rounded-[14px] border border-line bg-surface-2 p-4">
        <p className="flex items-center gap-2 text-sm font-medium">
          <BrandGlyph id="google" size={15} />
          Times Google showed your site
        </p>
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-tray" role="img" aria-label="Sample: 66% regular results, 34% AI answers">
          <span className="h-full bg-[var(--border-strong)]" style={{ width: "66%" }} />
          <span className="h-full bg-accent" style={{ width: "34%" }} />
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted">
          <span>Regular results 66%</span>
          <span>AI Overviews and AI Mode 34%</span>
        </div>
        <p className="mt-3 text-xs text-muted">Sample data</p>
      </div>
    </div>
  );
}
