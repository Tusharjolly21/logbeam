import { BellIcon, BotIcon, CodeIcon, CoinIcon, InboxIcon, LockIcon, SearchIcon, ServerIcon, SettingsIcon, ShareIcon, ShieldIcon } from "../icons";
import type { NavGroup } from "./nav";

/**
 * The pages of a site's settings, at /dashboard/<siteId>/settings/<path> ("" is General). Each topic has
 * its own page, so nobody scrolls past payment guides to change a time zone. Add a page here and it shows
 * in the settings menu.
 */
export const SITE_SETTINGS_NAV: NavGroup[] = [
  {
    label: null,
    items: [
      { path: "", label: "General", icon: SettingsIcon },
      { path: "install", label: "Install", icon: CodeIcon },
    ],
  },
  {
    label: "Collect",
    items: [
      { path: "revenue", label: "Revenue", icon: CoinIcon },
      { path: "crawlers", label: "AI crawlers", icon: BotIcon },
      { path: "search-console", label: "Search Console", icon: SearchIcon },
      { path: "import", label: "Import data", icon: InboxIcon },
    ],
  },
  {
    label: "Control",
    items: [
      { path: "exclusions", label: "Excluded traffic", icon: ShieldIcon },
      { path: "alerts", label: "Traffic alerts", icon: BellIcon },
      { path: "privacy", label: "Privacy requests", icon: LockIcon },
    ],
  },
  {
    label: "Share",
    items: [
      { path: "sharing", label: "Public link", icon: ShareIcon },
      { path: "warehouse", label: "Warehouse export", icon: ServerIcon },
    ],
  },
];

export function settingsHref(siteId: string, path: string): string {
  const base = `/dashboard/${siteId}/settings`;
  return path ? `${base}/${path}` : base;
}

/** Whether `path` is the settings page being shown. General only matches exactly; the others also match their sub-pages. */
export function isSettingsActive(pathname: string, siteId: string, path: string): boolean {
  const href = settingsHref(siteId, path);
  const clean = pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (!path) return clean === href;
  return clean === href || clean.startsWith(`${href}/`);
}
