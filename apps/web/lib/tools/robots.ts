import type { MarkId } from "@/lib/icons/brands";

/**
 * The AI crawler checker: reads a robots.txt the way RFC 9309 describes and says, for each AI crawler, whether it
 * may read the site. Pure functions, so the page, its tests and the worked example agree.
 */

/** What a robots.txt token controls. */
export type CrawlerUse = "training" | "search" | "user";

export interface AiCrawlerToken {
  /** The user-agent token as its company spells it in robots.txt. */
  token: string;
  company: string;
  mark: MarkId;
  use: CrawlerUse;
  /** One plain sentence on what it is for. */
  about: string;
  /** False when the company says this fetcher may not follow robots.txt. */
  followsRobots: boolean;
  /** A control token, not a crawler: it changes how another crawler's pages are used. */
  controlOnly?: true;
}

/** When the list below was read from each company's own crawler page (the sources in AI_CRAWLER_SOURCES). */
export const AI_CRAWLERS_CHECKED = "2026-12-13";

export const AI_CRAWLER_SOURCES: readonly (readonly [string, string])[] = [
  ["OpenAI crawlers", "https://developers.openai.com/api/docs/bots"],
  ["Anthropic crawlers", "https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler"],
  ["Perplexity crawlers", "https://docs.perplexity.ai/docs/resources/perplexity-crawlers"],
  ["Google common crawlers", "https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers"],
  ["About Applebot", "https://support.apple.com/en-us/119829"],
  ["Meta web crawlers", "https://developers.facebook.com/docs/sharing/webmasters/web-crawlers"],
];

export const AI_CRAWLER_TOKENS: readonly AiCrawlerToken[] = [
  { token: "GPTBot", company: "OpenAI", mark: "chatgpt", use: "training", about: "Collects pages that may be used to train OpenAI's models.", followsRobots: true },
  { token: "OAI-SearchBot", company: "OpenAI", mark: "chatgpt", use: "search", about: "Finds pages to show and link in ChatGPT search.", followsRobots: true },
  { token: "ChatGPT-User", company: "OpenAI", mark: "chatgpt", use: "user", about: "Opens a page because someone asked ChatGPT about it.", followsRobots: false },
  { token: "ClaudeBot", company: "Anthropic", mark: "anthropic", use: "training", about: "Collects pages that may be used to train Claude.", followsRobots: true },
  { token: "Claude-SearchBot", company: "Anthropic", mark: "anthropic", use: "search", about: "Indexes pages so Claude can find and cite them.", followsRobots: true },
  { token: "Claude-User", company: "Anthropic", mark: "anthropic", use: "user", about: "Opens a page because someone asked Claude about it.", followsRobots: true },
  { token: "PerplexityBot", company: "Perplexity", mark: "perplexity", use: "search", about: "Indexes pages to show and link in Perplexity answers.", followsRobots: true },
  { token: "Perplexity-User", company: "Perplexity", mark: "perplexity", use: "user", about: "Opens a page because someone asked Perplexity about it.", followsRobots: false },
  {
    token: "Google-Extended",
    company: "Google",
    mark: "google",
    use: "training",
    about: "Not a crawler: tells Google whether pages it crawls may be used for its Gemini models. Google Search is not affected.",
    followsRobots: true,
    controlOnly: true,
  },
  {
    token: "Applebot-Extended",
    company: "Apple",
    mark: "apple",
    use: "training",
    about: "Not a crawler: tells Apple whether pages Applebot crawls may be used to train its models.",
    followsRobots: true,
    controlOnly: true,
  },
  { token: "Meta-ExternalAgent", company: "Meta", mark: "meta", use: "training", about: "Collects pages to train Meta's AI models and index content.", followsRobots: true },
  { token: "Meta-ExternalFetcher", company: "Meta", mark: "meta", use: "user", about: "Opens a page because someone asked Meta AI about it.", followsRobots: false },
];

export const USE_LABELS: Record<CrawlerUse, string> = {
  training: "Model training",
  search: "AI search",
  user: "Asked by a person",
};

export interface RobotsRule {
  allow: boolean;
  path: string;
}

export interface RobotsGroup {
  /** User-agent values, lower case. */
  agents: readonly string[];
  rules: readonly RobotsRule[];
}

const MAX_BYTES = 500 * 1024;

/**
 * Groups of a robots.txt: one or more user-agent lines, then the allow/disallow lines under them. Comments and
 * other fields (sitemap, crawl-delay) are skipped. Like Google, only the first 500 KiB is read.
 */
export function parseRobots(text: string): RobotsGroup[] {
  const groups: { agents: string[]; rules: RobotsRule[] }[] = [];
  let current: { agents: string[]; rules: RobotsRule[] } | null = null;
  let lastWasAgent = false;
  for (const raw of text.slice(0, MAX_BYTES).split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      if (value) current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === "allow" || key === "disallow") {
      lastWasAgent = false;
      // An empty disallow allows everything: it adds no rule.
      if (current && value) current.rules.push({ allow: key === "allow", path: value });
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

/** The product token in a user-agent value: "GPTBot/1.1" and "gptbot" both name GPTBot. */
const agentToken = (agent: string) => agent.split("/")[0]!.trim();

export type RuleSource = "named" | "everyone" | "none";

/** The rules a crawler obeys: every group that names it, merged, or else the `*` groups, or else none. */
export function rulesFor(groups: readonly RobotsGroup[], token: string): { rules: RobotsRule[]; source: RuleSource } {
  const want = token.toLowerCase();
  const named = groups.filter((g) => g.agents.some((a) => agentToken(a) === want));
  if (named.length > 0) return { rules: named.flatMap((g) => g.rules), source: "named" };
  const everyone = groups.filter((g) => g.agents.includes("*"));
  if (everyone.length > 0) return { rules: everyone.flatMap((g) => g.rules), source: "everyone" };
  return { rules: [], source: "none" };
}

/** Whether a rule's pattern matches the start of a path. `*` matches any run of characters, a final `$` the end. */
export function patternMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = body
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${re}${anchored ? "$" : ""}`).test(path);
}

/** RFC 9309: the most specific (longest) matching rule wins; when an allow and a disallow tie, allow wins. */
export function isAllowed(rules: readonly RobotsRule[], path: string): boolean {
  let best: RobotsRule | null = null;
  for (const r of rules) {
    if (!patternMatches(r.path, path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow && !best.allow)) best = r;
  }
  return best ? best.allow : true;
}

export type Access = "allowed" | "blocked" | "partly";

export interface CrawlerVerdict {
  crawler: AiCrawlerToken;
  /** For the whole site: blocked when the home page is off limits, partly when only some paths are. */
  site: Access;
  /** For the page asked about. */
  page: boolean;
  source: RuleSource;
}

/** Normalises what someone types as a page: "pricing" and "https://x.com/pricing?a=1" both become a path. */
export function toPath(input: string): string {
  const v = input.trim();
  if (!v) return "/";
  try {
    if (/^https?:\/\//i.test(v)) {
      const u = new URL(v);
      return `${u.pathname}${u.search}`;
    }
  } catch {
    // Not a full address: read it as a path.
  }
  return v.startsWith("/") ? v : `/${v}`;
}

export function checkRobots(text: string, pagePath = "/"): CrawlerVerdict[] {
  const groups = parseRobots(text);
  const path = toPath(pagePath);
  return AI_CRAWLER_TOKENS.map((crawler) => {
    const { rules, source } = rulesFor(groups, crawler.token);
    const home = isAllowed(rules, "/");
    const someBlocked = rules.some((r) => !r.allow);
    return { crawler, site: !home ? "blocked" : someBlocked ? "partly" : "allowed", page: isAllowed(rules, path), source };
  });
}

/** How many crawlers may read the page asked about, and how many are kept out. */
export function summarize(verdicts: readonly CrawlerVerdict[]): { allowed: number; blocked: number } {
  const allowed = verdicts.filter((v) => v.page).length;
  return { allowed, blocked: verdicts.length - allowed };
}

/** The worked example on the page: AI search and people's questions allowed, training blocked. */
export const EXAMPLE_ROBOTS = `# Let AI assistants find and cite you, but keep pages out of model training
User-agent: GPTBot
User-agent: ClaudeBot
User-agent: Google-Extended
User-agent: Applebot-Extended
User-agent: Meta-ExternalAgent
Disallow: /

User-agent: *
Disallow: /admin/
Allow: /

Sitemap: https://example.com/sitemap.xml`;

/** robots.txt address of a domain someone types, or null when it isn't one. */
export function robotsUrl(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (!u.hostname.includes(".")) return null;
    return `${u.protocol}//${u.host}/robots.txt`;
  } catch {
    return null;
  }
}
