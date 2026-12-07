"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

/** Tabs under a site. Add a tab here for a new section at /dashboard/<siteId>/<path>. */
export const TABS: { path: string; label: string }[] = [
  { path: "", label: "Overview" },
  { path: "realtime", label: "Realtime" },
  { path: "visitors", label: "Visitors" },
  { path: "revenue", label: "Revenue" },
  { path: "crawlers", label: "AI crawlers" },
  { path: "goals", label: "Goals" },
  { path: "funnels", label: "Funnels" },
  { path: "settings", label: "Settings" },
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
            className={`relative shrink-0 rounded-full px-3.5 py-1.5 font-medium transition-colors ${active ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            {active && (
              <motion.span
                layoutId="site-tab-pill"
                aria-hidden
                className="absolute inset-0 rounded-full bg-tray"
                transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 38, mass: 0.8 }}
              />
            )}
            <span className="relative">{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
