"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useScrollEdges } from "../use-scroll-edges";
import { NavLink } from "./nav-link";
import { isSettingsActive, railLabel, settingsHref, SITE_SETTINGS_NAV } from "./settings-nav";

const RING = { type: "spring", stiffness: 520, damping: 40, mass: 0.7 } as const;

/**
 * The settings pages of a site. A grouped list beside the page on wide screens; on phones and tablets a rail of icon
 * tiles that scrolls sideways above it, the current page ringed.
 */
export function SettingsMenu({ siteId }: { siteId: string }) {
  const pathname = usePathname();
  return (
    <>
      <nav aria-label="Settings pages" className="settings-menu">
        {SITE_SETTINGS_NAV.map((g) => (
          <div key={g.label ?? "main"} className="settings-menu-group">
            {g.label && <p className="nav-label">{g.label}</p>}
            <ul className="settings-menu-list">
              {g.items.map((item) => (
                <li key={item.path}>
                  <NavLink href={settingsHref(siteId, item.path)} label={item.label} icon={item.icon} active={isSettingsActive(pathname, siteId, item.path)} group={`settings-${siteId}`} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <SettingsRail siteId={siteId} pathname={pathname} />
    </>
  );
}

/** Below lg: every settings page as an icon tile with one word under it, like a share sheet's row of apps. */
function SettingsRail({ siteId, pathname }: { siteId: string; pathname: string }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  // Bring the current page into view and fade whichever edge has more pages behind it.
  const { edges, onScroll } = useScrollEdges(ref, [pathname]);
  const items = SITE_SETTINGS_NAV.flatMap((g) => g.items);
  return (
    <nav ref={ref} aria-label="Settings pages" className="settings-rail" data-edges={edges} onScroll={onScroll}>
      <ul>
        {items.map((item) => {
          const active = isSettingsActive(pathname, siteId, item.path);
          const Icon = item.icon;
          return (
            <li key={item.path}>
              <Link href={settingsHref(siteId, item.path)} aria-current={active ? "page" : undefined} aria-label={item.label} className="rail-item">
                <span className="rail-tile">
                  {active && <motion.span layoutId={`rail-ring-${siteId}`} aria-hidden className="rail-ring" transition={reduce ? { duration: 0 } : RING} />}
                  <Icon width={20} height={20} aria-hidden className="relative" />
                </span>
                <span className="rail-word" aria-hidden>
                  {railLabel(item)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
