"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useScrollEdges } from "../use-scroll-edges";
import { NavLink } from "./nav-link";
import { isSettingsActive, settingsHref, SITE_SETTINGS_NAV } from "./settings-nav";

/**
 * The settings pages of a site. A grouped list beside the page on wide screens; one row that scrolls
 * sideways above it on narrow ones.
 */
export function SettingsMenu({ siteId }: { siteId: string }) {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);

  // On narrow screens the menu is one sideways row: bring the current page into view and fade the cut-off edge.
  const { edges, onScroll } = useScrollEdges(ref, [pathname]);

  return (
    <nav ref={ref} aria-label="Settings pages" className="settings-menu" data-edges={edges} onScroll={onScroll}>
      {SITE_SETTINGS_NAV.map((g) => (
        <div key={g.label ?? "main"} className="settings-menu-group">
          {g.label && <p className="nav-label hidden lg:block">{g.label}</p>}
          <ul className="settings-menu-list">
            {g.items.map((item) => (
              <li key={item.path} className="shrink-0">
                <NavLink href={settingsHref(siteId, item.path)} label={item.label} icon={item.icon} active={isSettingsActive(pathname, siteId, item.path)} group={`settings-${siteId}`} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
