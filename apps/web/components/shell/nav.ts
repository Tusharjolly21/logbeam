import type { ComponentType, SVGProps } from "react";
import { AlertIcon, AssistantIcon, BagIcon, BoltIcon, BotIcon, ChartIcon, CoinIcon, FunnelIcon, PeopleIcon, PersonIcon, PulseIcon, ReturnIcon, RocketIcon, RouteIcon, SearchIcon, SettingsIcon, TargetIcon, WrenchIcon } from "../icons";

export type NavIcon = ComponentType<SVGProps<SVGSVGElement>>;

/** One page of a site, at /dashboard/<siteId>/<path> ("" is the Overview). */
export interface NavItem {
  path: string;
  label: string;
  icon: NavIcon;
  /** One short word for tight spots, such as under an icon in the phone settings rail. Defaults to `label`. */
  short?: string;
}

/** A labelled block of the sidebar. The first group has no label: it holds the pages people open most. */
export interface NavGroup {
  label: string | null;
  items: NavItem[];
}

/** The sidebar of a site. Add a page here and it shows in the sidebar, the mobile menu and the command palette. */
export const SITE_NAV: NavGroup[] = [
  {
    label: null,
    items: [
      { path: "", label: "Overview", icon: ChartIcon },
      { path: "improve", label: "Improve", icon: WrenchIcon },
      { path: "realtime", label: "Realtime", icon: PulseIcon },
      { path: "launch", label: "Launch", icon: RocketIcon },
    ],
  },
  {
    label: "Audience",
    items: [
      { path: "visitors", label: "Visitors", icon: PeopleIcon },
      { path: "people", label: "People", icon: PersonIcon },
      { path: "returning", label: "Returning", icon: ReturnIcon },
      { path: "journeys", label: "Journeys", icon: RouteIcon },
    ],
  },
  {
    label: "Conversions",
    items: [
      { path: "goals", label: "Goals", icon: TargetIcon },
      { path: "funnels", label: "Funnels", icon: FunnelIcon },
      { path: "revenue", label: "Revenue", icon: CoinIcon },
      { path: "buyers", label: "Why people buy", icon: BagIcon },
    ],
  },
  {
    label: "Search and AI",
    items: [
      { path: "search", label: "Google search", icon: SearchIcon },
      { path: "ai-search", label: "AI search", icon: AssistantIcon },
      { path: "crawlers", label: "AI crawlers", icon: BotIcon },
    ],
  },
  {
    label: "Performance",
    items: [
      { path: "vitals", label: "Web vitals", icon: BoltIcon },
      { path: "problems", label: "Problems", icon: AlertIcon },
    ],
  },
];

/** Site settings: pinned to the bottom of the sidebar, apart from the reports. */
export const SITE_SETTINGS: NavItem = { path: "settings", label: "Settings", icon: SettingsIcon };

const OVERVIEW = SITE_NAV[0]!.items[0]!;

/** Every page of a site, in sidebar order. */
export const SITE_SECTIONS: NavItem[] = [...SITE_NAV.flatMap((g) => g.items), SITE_SETTINGS];

/** Query keys that follow you from page to page, so the date range you picked stays put. */
const KEPT_PARAMS = ["range", "from", "to"] as const;

/** `?range=…&from=…&to=…` from the current query, or "" when none is set. */
export function keptQuery(search: { get(key: string): string | null }): string {
  const keep = new URLSearchParams();
  for (const k of KEPT_PARAMS) {
    const v = search.get(k);
    if (v) keep.set(k, v);
  }
  return keep.size ? `?${keep}` : "";
}

export function sectionHref(siteId: string, path: string): string {
  const base = `/dashboard/${siteId}`;
  return path ? `${base}/${path}` : base;
}

/**
 * Whether `path` is the page being shown. The Overview only matches exactly; other pages also
 * match their sub-pages (a goal's detail page keeps Goals lit), but never a longer name that only
 * starts the same way.
 */
export function isSectionActive(pathname: string, siteId: string, path: string): boolean {
  const href = sectionHref(siteId, path);
  if (!path) return pathname === href || pathname === `${href}/`;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The page being shown, for titles. Falls back to the Overview. */
export function currentSection(pathname: string, siteId: string): NavItem {
  return SITE_SECTIONS.find((s) => s.path && isSectionActive(pathname, siteId, s.path)) ?? OVERVIEW;
}
