import { AI_HOSTS } from "./ai-sources";

/**
 * Channels: every visit's source grouped into a few plain buckets (Organic search, Social, Email...),
 * the way site owners think about traffic. Worked out from data every visit already has: the
 * referrer host (canonical, "" for direct and self-referrals), utm_source and utm_medium. Loosely
 * follows Google Analytics' default channel grouping, so numbers read the same for people moving over.
 *
 * The rules are data. `channelOf` applies them in TypeScript (memory store, tests) and `channelSql`
 * turns the same data into one ClickHouse expression, so both stores always agree.
 */
export const CHANNELS = [
  "paid_search",
  "paid_social",
  "paid_other",
  "email",
  "affiliates",
  "ai",
  "organic_search",
  "organic_video",
  "organic_social",
  "referral",
  "other_campaign",
  "direct",
] as const;
export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_LABELS: Record<Channel, string> = {
  paid_search: "Paid search",
  paid_social: "Paid social",
  paid_other: "Other ads",
  email: "Email",
  affiliates: "Affiliates",
  ai: "AI assistants",
  organic_search: "Organic search",
  organic_video: "Video",
  organic_social: "Social",
  referral: "Referral",
  other_campaign: "Other campaigns",
  direct: "Direct",
};

export function isChannel(value: string): value is Channel {
  return (CHANNELS as readonly string[]).includes(value);
}

/** A group of sources: referrer hosts (a subdomain matches too) and bare utm_source names ("google", "fb"). */
interface SourceGroup {
  hosts: readonly string[];
  names: readonly string[];
}

const SEARCH: SourceGroup = {
  hosts: [
    "google.com", "bing.com", "duckduckgo.com", "yahoo.com", "yahoo.co.jp", "yandex.ru", "yandex.com", "baidu.com", "ecosia.org",
    "search.brave.com", "startpage.com", "qwant.com", "naver.com", "seznam.cz", "sogou.com", "so.com", "kagi.com", "ask.com",
    "aol.com", "daum.net", "mojeek.com", "presearch.com", "search.yahoo.com",
    // Google's country sites send people too.
    "google.co.in", "google.co.uk", "google.de", "google.fr", "google.es", "google.it", "google.ca", "google.com.au", "google.com.br",
    "google.co.jp", "google.nl", "google.pl", "google.com.mx", "google.co.id", "google.com.tr", "google.ru", "google.com.pk", "google.ae",
  ],
  names: ["google", "bing", "duckduckgo", "yahoo", "baidu", "yandex", "ecosia", "brave", "startpage", "qwant", "naver", "kagi"],
};

const SOCIAL: SourceGroup = {
  hosts: [
    "facebook.com", "instagram.com", "x.com", "twitter.com", "t.co", "linkedin.com", "lnkd.in", "reddit.com", "pinterest.com",
    "tiktok.com", "threads.net", "threads.com", "bsky.app", "mastodon.social", "news.ycombinator.com", "producthunt.com",
    "quora.com", "tumblr.com", "snapchat.com", "discord.com", "t.me", "telegram.org", "whatsapp.com", "wa.me", "vk.com",
    "weibo.com", "messenger.com", "indiehackers.com", "lemmy.world", "dev.to",
  ],
  names: [
    "facebook", "fb", "instagram", "ig", "twitter", "x", "linkedin", "reddit", "pinterest", "tiktok", "threads", "bluesky",
    "mastodon", "hackernews", "hn", "producthunt", "ph", "quora", "discord", "telegram", "whatsapp", "snapchat",
  ],
};

const VIDEO: SourceGroup = {
  hosts: ["youtube.com", "youtu.be", "vimeo.com", "twitch.tv", "dailymotion.com", "wistia.com", "bilibili.com", "rumble.com", "loom.com"],
  names: ["youtube", "yt", "vimeo", "twitch"],
};

const EMAIL: SourceGroup = {
  hosts: [
    "mail.google.com", "outlook.live.com", "outlook.office.com", "outlook.office365.com", "mail.yahoo.com", "mail.proton.me",
    "mail.aol.com", "app.hey.com", "fastmail.com", "mail.zoho.com", "mail.yandex.ru",
  ],
  names: ["newsletter", "email", "mailchimp", "convertkit", "kit", "beehiiv", "substack", "buttondown", "loops", "resend", "sendgrid"],
};

const AI: SourceGroup = { hosts: AI_HOSTS, names: ["chatgpt", "openai", "perplexity", "claude", "gemini", "copilot"] };

/** utm_medium patterns. Kept to plain regular expressions that JavaScript and ClickHouse (RE2) read the same way. */
const MEDIUM = {
  paid: "^(.*cp.*|ppc|retargeting|paid.*|ads?)$",
  display: "^(display|banner|expandable|interstitial)$",
  email: "^(e-?mail|e_mail|e mail|newsletter)$",
  affiliate: "^affiliates?$",
  organic: "^organic$",
  video: "^(.*video.*)$",
  social: "^(social|social-network|social-media|sm|social network|social media)$",
  referral: "^(referral|app|link)$",
} as const;

/** What the rules read from one visit. Values are as stored; `channelOf` lowercases the UTM tags. */
export interface ChannelInput {
  /** The referrer host, "" when there is none (direct, or a link from the site itself). */
  referrer: string;
  utmSource: string;
  utmMedium: string;
}

const inHosts = (value: string, hosts: readonly string[]) => value !== "" && hosts.some((h) => value === h || value.endsWith(`.${h}`));
const fromGroup = (g: SourceGroup, ref: string, src: string) => inHosts(ref, g.hosts) || inHosts(src, g.hosts) || g.names.includes(src);
const medium = (pattern: string, m: string) => new RegExp(pattern).test(m);

/** The channel of one visit. The order matters: paid tags first, then email, AI, search, video, social. */
export function channelOf({ referrer, utmSource, utmMedium }: ChannelInput): Channel {
  const ref = referrer.toLowerCase();
  const src = utmSource.toLowerCase();
  const m = utmMedium.toLowerCase();
  const paid = medium(MEDIUM.paid, m);
  if (paid && fromGroup(SEARCH, ref, src)) return "paid_search";
  if (paid && (fromGroup(SOCIAL, ref, src) || fromGroup(VIDEO, ref, src))) return "paid_social";
  if (paid || medium(MEDIUM.display, m)) return "paid_other";
  if (medium(MEDIUM.email, m) || fromGroup(EMAIL, ref, src)) return "email";
  if (medium(MEDIUM.affiliate, m)) return "affiliates";
  if (fromGroup(AI, ref, src)) return "ai";
  if (fromGroup(SEARCH, ref, src) || medium(MEDIUM.organic, m)) return "organic_search";
  if (fromGroup(VIDEO, ref, src) || medium(MEDIUM.video, m)) return "organic_video";
  if (fromGroup(SOCIAL, ref, src) || medium(MEDIUM.social, m)) return "organic_social";
  if (ref !== "" || medium(MEDIUM.referral, m)) return "referral";
  if (src !== "" || m !== "") return "other_campaign";
  return "direct";
}

// --- ClickHouse -----------------------------------------------------------------------------------

const SAFE_HOST = /^[a-z0-9.-]+$/;
const SAFE_NAME = /^[a-z0-9._-]+$/;
const SAFE_PATTERN = /^[a-z0-9.*?^$|() _-]+$/;

/** A constant as an SQL string literal. Only checked constants of this file reach here, never user input. */
function literal(value: string, safe: RegExp): string {
  if (!safe.test(value)) throw new Error(`Unsafe channel rule constant: ${value}`);
  return `'${value}'`;
}

const array = (values: readonly string[], safe: RegExp) => `[${values.map((v) => literal(v, safe)).join(", ")}]`;
const hostSql = (expr: string, hosts: readonly string[]) => `(${expr} != '' AND arrayExists(h -> ${expr} = h OR endsWith(${expr}, concat('.', h)), ${array(hosts, SAFE_HOST)}))`;
const groupSql = (g: SourceGroup, ref: string, src: string) => `(${hostSql(ref, g.hosts)} OR ${hostSql(src, g.hosts)} OR has(${array(g.names, SAFE_NAME)}, ${src}))`;
const mediumSql = (pattern: string, m: string) => `match(${m}, ${literal(pattern, SAFE_PATTERN)})`;

/**
 * The ClickHouse expression for `channelOf`, given SQL expressions for the three inputs. Mirrors it
 * branch for branch; parity is checked against the memory store on a real ClickHouse in CI.
 */
export function channelSql(referrer: string, utmSource: string, utmMedium: string): string {
  const ref = `lowerUTF8(${referrer})`;
  const src = `lowerUTF8(${utmSource})`;
  const m = `lowerUTF8(${utmMedium})`;
  const paid = mediumSql(MEDIUM.paid, m);
  const branches: [string, Channel][] = [
    [`${paid} AND ${groupSql(SEARCH, ref, src)}`, "paid_search"],
    [`${paid} AND (${groupSql(SOCIAL, ref, src)} OR ${groupSql(VIDEO, ref, src)})`, "paid_social"],
    [`${paid} OR ${mediumSql(MEDIUM.display, m)}`, "paid_other"],
    [`${mediumSql(MEDIUM.email, m)} OR ${groupSql(EMAIL, ref, src)}`, "email"],
    [mediumSql(MEDIUM.affiliate, m), "affiliates"],
    [groupSql(AI, ref, src), "ai"],
    [`${groupSql(SEARCH, ref, src)} OR ${mediumSql(MEDIUM.organic, m)}`, "organic_search"],
    [`${groupSql(VIDEO, ref, src)} OR ${mediumSql(MEDIUM.video, m)}`, "organic_video"],
    [`${groupSql(SOCIAL, ref, src)} OR ${mediumSql(MEDIUM.social, m)}`, "organic_social"],
    [`${ref} != '' OR ${mediumSql(MEDIUM.referral, m)}`, "referral"],
    [`${src} != '' OR ${m} != ''`, "other_campaign"],
  ];
  return `multiIf(${branches.map(([cond, ch]) => `(${cond}), '${ch}'`).join(", ")}, 'direct')`;
}
