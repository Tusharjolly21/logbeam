"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { isSectionActive, keptQuery, sectionHref, SITE_NAV, SITE_SETTINGS, type NavItem } from "./nav";
import { NavLink } from "./nav-link";

/** A site's pages, grouped, with Settings pinned at the foot. The picked date range follows you between pages. */
export function SidebarNav({ siteId, settings = true }: { siteId: string; /** False leaves Settings out, as on the public demo. */ settings?: boolean }) {
  const pathname = usePathname();
  const qs = keptQuery(useSearchParams());

  const link = (item: NavItem) => (
    <li key={item.path}>
      <NavLink href={`${sectionHref(siteId, item.path)}${qs}`} label={item.label} icon={item.icon} active={isSectionActive(pathname, siteId, item.path)} group={siteId} />
    </li>
  );

  return (
    <nav aria-label="Site pages" className="flex min-h-0 flex-1 flex-col">
      <div className="-mx-1 min-h-0 flex-1 space-y-5 overflow-y-auto px-1 pb-4 [scrollbar-width:thin]">
        {SITE_NAV.map((g) => (
          <div key={g.label ?? "main"}>
            {g.label && <p className="nav-label">{g.label}</p>}
            <ul className="space-y-px">{g.items.map(link)}</ul>
          </div>
        ))}
      </div>
      {settings && <ul className="border-t border-line/70 pt-2">{link(SITE_SETTINGS)}</ul>}
    </nav>
  );
}
