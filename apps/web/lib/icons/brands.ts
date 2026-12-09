import { BRAND_ICON_DATA, type BrandIconData } from "./brand-icons.generated";

/** A logo that ships inside LogBeam (no network, no third party at runtime). */
export type BrandId = keyof typeof BRAND_ICON_DATA;

export function brandIcon(id: BrandId): BrandIconData {
  return BRAND_ICON_DATA[id];
}

/** Names the product mentions whose logo is not bundled (Simple Icons has none): drawn as an icon tile. */
export type MonogramId = "dodo" | "polar" | "fathom";

/** Anything that can be shown with a mark: a bundled logo or an icon tile. */
export type MarkId = BrandId | MonogramId;

/** Companies that run AI crawlers (as services/crawlerd names them), by the logo that stands for them. */
const COMPANIES: Readonly<Record<string, BrandId>> = {
  openai: "chatgpt",
  anthropic: "anthropic",
  perplexity: "perplexity",
  meta: "meta",
  amazon: "amazon",
  apple: "apple",
  bytedance: "bytedance",
  duckduckgo: "duckduckgo",
  google: "google",
};

/** The logo of a company by its name, or null when none is bundled. */
export function brandForCompany(name: string): BrandId | null {
  return COMPANIES[name.trim().toLowerCase()] ?? null;
}

/**
 * Hosts a brand is known by. A host matches when it is one of these or a subdomain of one, so
 * "out.reddit.com" is Reddit. Order matters: the first match wins, which is why Gemini (a
 * google.com subdomain) comes before Google.
 */
const HOSTS: ReadonlyArray<readonly [BrandId, readonly string[]]> = [
  ["gemini", ["gemini.google.com", "bard.google.com"]],
  ["chatgpt", ["chatgpt.com", "chat.openai.com", "openai.com"]],
  ["perplexity", ["perplexity.ai"]],
  ["claude", ["claude.ai"]],
  ["duckduckgo", ["duckduckgo.com"]],
  ["ecosia", ["ecosia.org"]],
  ["baidu", ["baidu.com"]],
  ["x", ["x.com", "t.co", "twitter.com"]],
  ["github", ["github.com", "github.io"]],
  ["facebook", ["facebook.com", "fb.com", "fb.me", "m.me"]],
  ["instagram", ["instagram.com"]],
  ["linkedin", ["linkedin.com", "lnkd.in"]],
  ["reddit", ["reddit.com", "redd.it"]],
  ["youtube", ["youtube.com", "youtu.be"]],
  ["hackernews", ["news.ycombinator.com", "ycombinator.com"]],
  ["producthunt", ["producthunt.com"]],
  ["devto", ["dev.to"]],
  ["medium", ["medium.com"]],
  ["substack", ["substack.com"]],
  ["stackoverflow", ["stackoverflow.com"]],
  ["wikipedia", ["wikipedia.org"]],
  ["telegram", ["t.me", "telegram.org"]],
  ["whatsapp", ["whatsapp.com", "wa.me"]],
  ["discord", ["discord.com", "discord.gg"]],
  ["slack", ["slack.com"]],
  ["pinterest", ["pinterest.com", "pin.it"]],
  ["tiktok", ["tiktok.com"]],
  ["twitch", ["twitch.tv"]],
  ["quora", ["quora.com"]],
  ["mastodon", ["mastodon.social"]],
  ["bluesky", ["bsky.app"]],
  ["threads", ["threads.net"]],
];

/** google.com, google.co.uk, google.de, www.google.fr, mail.google.com... */
const GOOGLE_HOST = /(?:^|\.)google\.(?:com?\.[a-z]{2}|[a-z]{2,3})$/;

/** The brand a referrer host belongs to, or null. */
export function brandForHost(host: string): BrandId | null {
  const h = host.toLowerCase();
  for (const [id, hosts] of HOSTS)
    if (hosts.some((x) => h === x || h.endsWith(`.${x}`))) return id;
  return GOOGLE_HOST.test(h) ? "google" : null;
}

/** Names people put in utm_source or that sources arrive as ("twitter", "Hacker News"). */
const NAMES: Readonly<Record<string, BrandId>> = {
  google: "google",
  duckduckgo: "duckduckgo",
  ecosia: "ecosia",
  baidu: "baidu",
  x: "x",
  twitter: "x",
  github: "github",
  facebook: "facebook",
  fb: "facebook",
  instagram: "instagram",
  ig: "instagram",
  linkedin: "linkedin",
  reddit: "reddit",
  youtube: "youtube",
  hackernews: "hackernews",
  hn: "hackernews",
  ycombinator: "hackernews",
  producthunt: "producthunt",
  devto: "devto",
  medium: "medium",
  substack: "substack",
  stackoverflow: "stackoverflow",
  wikipedia: "wikipedia",
  telegram: "telegram",
  whatsapp: "whatsapp",
  discord: "discord",
  slack: "slack",
  pinterest: "pinterest",
  tiktok: "tiktok",
  twitch: "twitch",
  quora: "quora",
  mastodon: "mastodon",
  bluesky: "bluesky",
  threads: "threads",
  chatgpt: "chatgpt",
  openai: "chatgpt",
  perplexity: "perplexity",
  claude: "claude",
  gemini: "gemini",
  chrome: "chrome",
  chromeos: "chrome",
  safari: "safari",
  firefox: "firefox",
  edge: "edge",
  opera: "opera",
  brave: "brave",
  windows: "windows",
  macos: "apple",
  ios: "apple",
  android: "android",
  linux: "linux",
};

/** The brand a plain name stands for ("Hacker News", "Twitter / X"), or null. */
export function brandForName(name: string): BrandId | null {
  const key = name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return NAMES[key] ?? NAMES[key.replace(/(?:mobile|browser)$/, "")] ?? null;
}

/**
 * MCP clients by the name they register with ("Claude", "Claude Code", "Cursor", "Codex"). Names
 * are chosen by the app itself, so this only picks a logo; it never vouches for who the app is.
 */
const APPS: ReadonlyArray<readonly [BrandId, RegExp]> = [
  ["claude", /\bclaude\b|anthropic/i],
  ["cursor", /\bcursor\b/i],
  ["chatgpt", /chatgpt|openai|\bcodex\b/i],
  ["gemini", /gemini/i],
  ["perplexity", /perplexity/i],
];

/** The logo of a connected AI app by its registered name, or null for one we don't know. */
export function brandForApp(name: string): BrandId | null {
  return APPS.find(([, re]) => re.test(name))?.[0] ?? null;
}
