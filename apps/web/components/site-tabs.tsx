"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

/** Tabs under a site. Add a tab here for a new section at /dashboard/<siteId>/<path>. */
export const TABS: { path: string; label: string }[] = [
  { path: "", label: "Overview" },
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
    <nav aria-label="Site sections" className="flex gap-1 border-b border-line text-sm">
      {TABS.map((t) => {
        const href = t.path ? `${base}/${t.path}` : base;
        const active = t.path ? pathname.startsWith(href) : pathname === base;
        return (
          <Link
            key={t.path}
            href={`${href}${qs}`}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 ${active ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
