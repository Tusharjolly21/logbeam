/**
 * What the Cmd+K palette can do, and how typing narrows it. Pure, so the ranking is tested without a browser.
 */

export type CommandGroup = "This site" | "Sites" | "Workspace" | "Actions";
export const GROUP_ORDER: readonly CommandGroup[] = ["This site", "Sites", "Workspace", "Actions"];

/** Which icon the palette draws: a site section's own, a site's letter tile, or a named line icon. */
export type CommandIcon =
  | { kind: "section"; path: string }
  | { kind: "site"; domain: string }
  | { kind: "named"; name: "grid" | "plus" | "person" | "people" | "bell" | "card" | "assistant" | "theme" | "download" };

export type CommandRun = { kind: "go"; href: string } | { kind: "theme" };

export interface CommandItem {
  /** Stable and unique, used as the option's DOM id. */
  id: string;
  group: CommandGroup;
  label: string;
  /** A second, quieter line (a site's domain). */
  hint?: string;
  /** Other words that find it ("team" finds Members). */
  keywords: readonly string[];
  icon: CommandIcon;
  run: CommandRun;
}

export interface SiteSection {
  /** Path under /dashboard/<siteId>, "" for the overview. */
  path: string;
  label: string;
}

export interface PaletteInput {
  sites: readonly { id: string; name: string; domain: string }[];
  /** The site the page is about, if any. */
  currentSiteId: string | null;
  sections: readonly SiteSection[];
  /** Viewers cannot add sites. */
  canEdit: boolean;
}

/** Extra words per section path, so the common names for a report find it. */
const SECTION_KEYWORDS: Record<string, readonly string[]> = {
  "": ["dashboard", "home", "stats", "traffic", "pages", "sources"],
  realtime: ["live", "now", "online", "globe"],
  visitors: ["people", "journeys", "sessions", "users"],
  revenue: ["money", "sales", "payments", "attribution"],
  crawlers: ["ai", "bots", "gptbot", "llm"],
  goals: ["conversions", "events"],
  funnels: ["drop-off", "steps", "conversion"],
  settings: ["install", "script", "snippet", "time zone", "domain", "share", "delete"],
};

/** Every command for this page: the current site's sections first, then sites, workspace pages and actions. */
export function paletteItems({ sites, currentSiteId, sections, canEdit }: PaletteInput): CommandItem[] {
  const items: CommandItem[] = [];
  const current = currentSiteId ? sites.find((s) => s.id === currentSiteId) : undefined;
  if (current) {
    const base = `/dashboard/${current.id}`;
    for (const s of sections)
      items.push({
        id: `section-${s.path || "overview"}`,
        group: "This site",
        label: s.label,
        keywords: [...(SECTION_KEYWORDS[s.path] ?? []), current.name],
        icon: { kind: "section", path: s.path },
        run: { kind: "go", href: s.path ? `${base}/${s.path}` : base },
      });
    items.push({
      id: "site-import",
      group: "This site",
      label: "Import data",
      keywords: ["umami", "posthog", "plausible", "migrate", current.name],
      icon: { kind: "named", name: "download" },
      run: { kind: "go", href: `${base}/settings/import` },
    });
  }
  if (sites.length > 1)
    items.push({
      id: "all-sites",
      group: "Sites",
      label: "All websites",
      keywords: ["overview", "every site", "sites"],
      icon: { kind: "named", name: "grid" },
      run: { kind: "go", href: "/dashboard" },
    });
  for (const s of sites)
    items.push({
      id: `site-${s.id}`,
      group: "Sites",
      label: s.name,
      hint: s.name !== s.domain ? s.domain : undefined,
      keywords: [s.domain, "site", "switch"],
      icon: { kind: "site", domain: s.domain },
      run: { kind: "go", href: `/dashboard/${s.id}` },
    });
  items.push(
    {
      id: "account",
      group: "Workspace",
      label: "Account",
      keywords: ["profile", "password", "email", "name", "delete account"],
      icon: { kind: "named", name: "person" },
      run: { kind: "go", href: "/settings/account" },
    },
    { id: "members", group: "Workspace", label: "Members", keywords: ["team", "invite", "roles", "seats"], icon: { kind: "named", name: "people" }, run: { kind: "go", href: "/settings/members" } },
    {
      id: "notifications",
      group: "Workspace",
      label: "Email reports",
      keywords: ["notifications", "weekly", "monthly", "digest"],
      icon: { kind: "named", name: "bell" },
      run: { kind: "go", href: "/settings/notifications" },
    },
    {
      id: "billing",
      group: "Workspace",
      label: "Billing",
      keywords: ["plan", "usage", "invoice", "upgrade", "subscription"],
      icon: { kind: "named", name: "card" },
      run: { kind: "go", href: "/billing" },
    },
    {
      id: "ai-access",
      group: "Workspace",
      label: "AI access",
      keywords: ["mcp", "claude", "cursor", "chatgpt", "token", "api"],
      icon: { kind: "named", name: "assistant" },
      run: { kind: "go", href: "/settings/ai-access" },
    },
  );
  if (canEdit)
    items.push({
      id: "add-site",
      group: "Actions",
      label: "Add a site",
      keywords: ["new", "create", "website", "domain"],
      icon: { kind: "named", name: "plus" },
      run: { kind: "go", href: "/sites/new" },
    });
  items.push({
    id: "theme",
    group: "Actions",
    label: "Switch light or dark theme",
    keywords: ["dark mode", "light mode", "appearance"],
    icon: { kind: "named", name: "theme" },
    run: { kind: "theme" },
  });
  return items;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/** Whether every character of `needle` appears in `hay` in order ("rlt" in "realtime"). */
function isSubsequence(needle: string, hay: string): boolean {
  let i = 0;
  for (const ch of hay) if (ch === needle[i]) i++;
  return i === needle.length;
}

/** How well one word of the query fits an item; 0 when it does not. Label hits beat hint and keyword hits. */
function tokenScore(token: string, item: CommandItem): number {
  const label = norm(item.label);
  if (label.startsWith(token)) return 100;
  if (label.split(/[\s/.-]+/).some((w) => w.startsWith(token))) return 80;
  if (label.includes(token)) return 60;
  const others = [item.hint ?? "", ...item.keywords].map(norm);
  if (others.some((o) => o.startsWith(token) || o.split(/[\s/.-]+/).some((w) => w.startsWith(token)))) return 40;
  if (others.some((o) => o.includes(token))) return 30;
  if (token.length >= 2 && isSubsequence(token, label.replace(/\s+/g, ""))) return 10;
  return 0;
}

/**
 * The items matching `query`, best first. Every word of the query has to match; with no query the
 * items keep their order. Equal scores keep their order too, so the current site stays on top.
 */
export function searchItems(items: readonly CommandItem[], query: string): CommandItem[] {
  const tokens = norm(query).trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [...items];
  const scored: { item: CommandItem; score: number; index: number }[] = [];
  items.forEach((item, index) => {
    let score = 0;
    for (const t of tokens) {
      const s = tokenScore(t, item);
      if (s === 0) return;
      score += s;
    }
    scored.push({ item, score, index });
  });
  return scored.sort((a, b) => b.score - a.score || a.index - b.index).map((s) => s.item);
}

/** The site a dashboard path is about: `/dashboard/<id>/...` with an id from `siteIds`. */
export function siteIdFromPath(pathname: string, siteIds: readonly string[]): string | null {
  const m = /^\/dashboard\/([^/?#]+)/.exec(pathname);
  if (!m) return null;
  const id = decodeURIComponent(m[1]!);
  return siteIds.includes(id) ? id : null;
}

/** Cmd+K on macOS, Ctrl+K elsewhere; either opens the palette. */
export function isPaletteShortcut(e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }): boolean {
  return e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
}
