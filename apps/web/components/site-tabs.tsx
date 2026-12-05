"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

/** Tabs under a site. Add a tab here for a new section at /dashboard/<siteId>/<path>. */
export const TABS: { path: string; label: string }[] = [
  { path: "", label: "Overview" },
  { path: "realtime", label: "Realtime" },
  { path: "visitors", label: "Visitors" },
  { path: "revenue", label: "Revenue" },
  { path: "goals", label: "Goals" },
  { path: "funnels", label: "Funnels" },
  { path: "settings", label: "Settings" },
];

const RANGE_PARAMS = ["range", "from", "to"];

export function SiteTabs({ siteId }: { siteId: string }) {
  const pathname = usePathname();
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
    <nav aria-label="Site sections" className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 text-sm [scrollbar-width:none] sm:mx-0 sm:px-0">
      {TABS.map((t) => {
        const href = t.path ? `${base}/${t.path}` : base;
        const active = t.path ? pathname.startsWith(href) : pathname === base;
        return (
          <Link
            key={t.path}
            href={`${href}${qs}`}
            aria-current={active ? "page" : undefined}
            className={`relative shrink-0 px-3.5 py-3 font-medium transition-colors ${active ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            {t.label}
            {active && <span aria-hidden className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-[image:var(--beam)]" />}
          </Link>
        );
      })}
    </nav>
  );
}
