"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ComponentType, SVGProps } from "react";
import { BoltIcon, BotIcon, ChartIcon, CoinIcon, FunnelIcon, PeopleIcon, PersonIcon, PulseIcon, RocketIcon, RouteIcon, SettingsIcon, SparkleIcon, TargetIcon } from "./icons";

/** Tabs under a site. Add a tab here for a new section at /dashboard/<siteId>/<path>. */
export const TABS: { path: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { path: "", label: "Overview", icon: ChartIcon },
  { path: "realtime", label: "Realtime", icon: PulseIcon },
  { path: "launch", label: "Launch", icon: RocketIcon },
  { path: "visitors", label: "Visitors", icon: PeopleIcon },
  { path: "people", label: "People", icon: PersonIcon },
  { path: "revenue", label: "Revenue", icon: CoinIcon },
  { path: "ai-search", label: "AI search", icon: SparkleIcon },
  { path: "crawlers", label: "AI crawlers", icon: BotIcon },
  { path: "journeys", label: "Journeys", icon: RouteIcon },
  { path: "vitals", label: "Web vitals", icon: BoltIcon },
  { path: "goals", label: "Goals", icon: TargetIcon },
  { path: "funnels", label: "Funnels", icon: FunnelIcon },
  { path: "settings", label: "Settings", icon: SettingsIcon },
];

const RANGE_PARAMS = ["range", "from", "to"];

export function SiteTabs({ siteId }: { siteId: string }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const search = useSearchParams();
  // Keep the selected date range when switching tabs.
  const keep = new URLSearchParams();
  for (const k of RANGE_PARAMS) {
    const v = search.get(k);
    if (v) keep.set(k, v);
  }
  const qs = keep.size ? `?${keep}` : "";
  const base = `/dashboard/${siteId}`;
  return (
    <nav aria-label="Site sections" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 text-sm [scrollbar-width:none] sm:mx-0 sm:px-0">
      {TABS.map((t) => {
        const href = t.path ? `${base}/${t.path}` : base;
        const active = t.path ? pathname.startsWith(href) : pathname === base;
        return (
          <Link
            key={t.path}
            href={`${href}${qs}`}
            aria-current={active ? "page" : undefined}
            className={`relative shrink-0 rounded-full px-2.5 py-1.5 font-medium transition-colors ${active ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            {active && (
              <motion.span
                layoutId="site-tab-pill"
                aria-hidden
                className="absolute inset-0 rounded-full bg-tray"
                transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 38, mass: 0.8 }}
              />
            )}
            <span className="relative inline-flex items-center gap-1.5">
              <t.icon width={14} height={14} className={`shrink-0 transition-colors ${active ? "text-accent" : ""}`} aria-hidden />
              {t.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
