import { canonicalReferrerHost } from "@logbeam/shared";
import { BRAND_ICON_DATA, type BrandIconData } from "./brand-icons.generated";

/** A logo that ships inside LogBeam (no network, no third party at runtime). */
export type BrandId = keyof typeof BRAND_ICON_DATA;

export function brandIcon(id: BrandId): BrandIconData {
  return BRAND_ICON_DATA[id];
}

/** Anything the product shows with a logo. Every name has its real logo bundled, so this is a BrandId. */
export type MarkId = BrandId;

/**
 * Same-origin URL of a brand's official full-colour mark (public/logos), or null when its logo is one colour and is
 * drawn from `path`. `dark` asks for the copy made for dark backgrounds, where the brand has one.
 */
export function brandArtUrl(id: BrandId, { dark = false }: { dark?: boolean } = {}): string | null {
  const art: BrandIconData["art"] = BRAND_ICON_DATA[id].art;
  if (!art) return null;
  return `/logos/${id}${dark && art.dark ? "-dark" : ""}.svg?v=${art.v}`;
}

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
  ["gmail", ["mail.google.com", "gmail.com"]],
  ["googlenews", ["news.google.com"]],
  ["chatgpt", ["chatgpt.com", "chat.openai.com", "openai.com"]],
  ["perplexity", ["perplexity.ai"]],
  ["claude", ["claude.ai"]],
  ["metaai", ["meta.ai"]],
  ["mistral", ["mistral.ai"]],
  ["deepseek", ["deepseek.com"]],
  ["qwen", ["qwen.ai"]],
  ["kimi", ["kimi.com", "moonshot.cn"]],
  ["poe", ["poe.com"]],
  ["copilot", ["copilot.microsoft.com", "copilot.cloud.microsoft"]],
  ["grok", ["grok.com"]],
  ["phind", ["phind.com"]],
  ["huggingface", ["huggingface.co"]],
  ["bing", ["bing.com"]],
  ["brave", ["search.brave.com", "brave.com"]],
  ["duckduckgo", ["duckduckgo.com", "duck.ai"]],
  ["ecosia", ["ecosia.org"]],
  ["baidu", ["baidu.com"]],
  ["kagi", ["kagi.com"]],
  ["startpage", ["startpage.com"]],
  ["qwant", ["qwant.com"]],
  ["mojeek", ["mojeek.com"]],
  ["sogou", ["sogou.com"]],
  ["naver", ["naver.com"]],
  ["outlook", ["outlook.live.com", "outlook.office.com", "outlook.office365.com"]],
  ["protonmail", ["mail.proton.me", "proton.me"]],
  ["messenger", ["messenger.com", "m.me"]],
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
  ["threads", ["threads.net", "threads.com"]],
  ["snapchat", ["snapchat.com"]],
  ["vk", ["vk.com", "vk.ru"]],
  ["weibo", ["weibo.com", "weibo.cn"]],
  ["wechat", ["wechat.com", "weixin.qq.com"]],
  ["line", ["line.me"]],
  ["kakaotalk", ["kakaotalk.com", "kakao.com"]],
  ["signal", ["signal.org", "signal.me"]],
  ["xing", ["xing.com"]],
  ["tumblr", ["tumblr.com"]],
  ["vimeo", ["vimeo.com"]],
  ["dribbble", ["dribbble.com"]],
  ["behance", ["behance.net"]],
  ["hashnode", ["hashnode.com", "hashnode.dev"]],
  ["indiehackers", ["indiehackers.com"]],
  ["flipboard", ["flipboard.com"]],
  ["feedly", ["feedly.com"]],
  ["notion", ["notion.so", "notion.site", "notion.com"]],
  ["vercel", ["vercel.com", "v0.dev", "v0.app"]],
  ["netlify", ["netlify.com"]],
  ["stripe", ["stripe.com"]],
  ["paypal", ["paypal.com"]],
  ["shopify", ["shopify.com"]],
  ["gumroad", ["gumroad.com"]],
  ["lemonsqueezy", ["lemonsqueezy.com"]],
];

/** google.com, google.co.uk, google.de, www.google.fr, mail.google.com... */
const GOOGLE_HOST = /(?:^|\.)google\.(?:com?\.[a-z]{2}|[a-z]{2,3})$/;

/** The brand a referrer host belongs to, or null. */
export function brandForHost(host: string): BrandId | null {
  // The name the source is stored under, so rows from before a rule existed and Android app ids resolve too.
  const h = canonicalReferrerHost(host);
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
  bing: "bing",
  snapchat: "snapchat",
  vk: "vk",
  weibo: "weibo",
  wechat: "wechat",
  line: "line",
  kakaotalk: "kakaotalk",
  signal: "signal",
  messenger: "messenger",
  gmail: "gmail",
  outlook: "outlook",
  notion: "notion",
  vercel: "vercel",
  kagi: "kagi",
  naver: "naver",
  metaai: "metaai",
  deepseek: "deepseek",
  mistral: "mistral",
  chatgpt: "chatgpt",
  openai: "chatgpt",
  perplexity: "perplexity",
  claude: "claude",
  gemini: "gemini",
  copilot: "copilot",
  grok: "grok",
  phind: "phind",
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

/** The brand an app's registered name points to, or null for one we don't know. Never shown on its own. */
export function brandForApp(name: string): BrandId | null {
  return APPS.find(([, re]) => re.test(name))?.[0] ?? null;
}
