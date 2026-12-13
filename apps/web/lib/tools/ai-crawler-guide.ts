import type { DocSection } from "@/lib/docs/guides";
import { AI_CRAWLER_SOURCES, AI_CRAWLER_TOKENS, AI_CRAWLERS_CHECKED, EXAMPLE_ROBOTS, USE_LABELS } from "./robots";
import { questionsSection, toolCrumbs, toolJsonLd, toolMetadata, type ToolFaq, type ToolPageInfo } from "./tool-page";

type Env = Record<string, string | undefined>;

export const AI_CRAWLER_PAGE = {
  path: "/tools/ai-crawler-checker",
  title: "AI crawler checker",
  label: "AI crawler checker",
  metaTitle: "AI Crawler Checker: is GPTBot blocked in your robots.txt? · LogBeam",
  description: "Paste your robots.txt and see which AI crawlers can read your site: GPTBot, ClaudeBot, PerplexityBot, Google-Extended and more. Free, no sign-up.",
  lead: "Paste your robots.txt to see, crawler by crawler, whether ChatGPT, Claude, Perplexity, Google and Meta may read your site and use it for training, AI search or people's questions.",
  blurb: "See which AI crawlers your robots.txt lets in, from GPTBot to Google-Extended.",
  icon: "bot",
  appName: "LogBeam AI crawler checker",
  image: { title: "AI crawler checker", subtitle: "Who may read your site?" },
} as const satisfies ToolPageInfo;

export const AI_CRAWLER_CRUMBS = toolCrumbs(AI_CRAWLER_PAGE);

export const AI_CRAWLER_FAQ: readonly ToolFaq[] = [
  {
    q: "How do I block GPTBot in robots.txt?",
    a: "Add a group for it: \"User-agent: GPTBot\" on one line and \"Disallow: /\" on the next. That keeps OpenAI's training crawler out without touching OAI-SearchBot, so your pages can still appear in ChatGPT search.",
  },
  {
    q: "Does blocking AI crawlers remove me from Google Search?",
    a: "No. Google-Extended only controls whether Google may use your pages for its Gemini models. Googlebot, which builds Google Search, is a separate token, and this checker leaves it out on purpose.",
  },
  {
    q: "Do AI crawlers obey robots.txt?",
    a: "The training and search crawlers in this list do, by their companies' own pages. Fetchers that open a page because a person asked, such as ChatGPT-User, Perplexity-User and Meta-ExternalFetcher, may not: their companies say robots.txt rules may not apply to them.",
  },
  {
    q: "Should I block AI crawlers?",
    a: "Block training crawlers if you don't want your pages used to train models. Keep the search crawlers allowed if you want ChatGPT, Claude and Perplexity to find and link to you, which is where AI referral traffic comes from.",
  },
  {
    q: "Does this tool fetch my robots.txt?",
    a: "No. You paste it, and the check runs in your browser. Nothing you paste leaves the page.",
  },
];

const tokenRows = AI_CRAWLER_TOKENS.map((c) => [c.token, `${c.company}, ${USE_LABELS[c.use].toLowerCase()}. ${c.about}${c.followsRobots ? "" : " Its company says robots.txt may not apply."}`]);

export const AI_CRAWLER_SECTIONS: readonly DocSection[] = [
  {
    id: "how-it-reads",
    icon: "check",
    title: "How the checker reads your robots.txt",
    blocks: [
      {
        kind: "p",
        text: "It follows the robots.txt standard (RFC 9309), the way the crawlers do. A crawler obeys the groups that name it, merged together. Only when none names it does it fall back to the `User-agent: *` group. Within those rules the longest matching path wins, and when an allow and a disallow are the same length, allow wins.",
      },
      {
        kind: "list",
        items: [
          "**Blocked**: the home page is disallowed, so the crawler should stay off the whole site.",
          "**Partly**: the home page is allowed but some paths are disallowed, such as `/admin/`.",
          "**Allowed**: no rule keeps it out.",
        ],
      },
    ],
  },
  {
    id: "crawlers",
    icon: "bot",
    title: "The AI crawlers it checks",
    blocks: [
      { kind: "table", head: ["robots.txt token", "Who and what for"], rows: tokenRows },
      {
        kind: "p",
        text: `Read from each company's own crawler page (${AI_CRAWLER_SOURCES.map(([label]) => label).join(", ")}) on ${AI_CRAWLERS_CHECKED}. The links are under the checker.`,
      },
    ],
  },
  {
    id: "block-training",
    icon: "ban",
    title: "Block AI training, keep AI search",
    blocks: [
      {
        kind: "p",
        text: "Most sites want AI assistants to find and cite them, but not to hand their pages over for model training. This robots.txt does that: the training crawlers and control tokens get `Disallow: /`, and everyone else, including the AI search crawlers, follows the normal rules.",
      },
      { kind: "code", label: "robots.txt", code: EXAMPLE_ROBOTS },
    ],
  },
  {
    id: "in-logbeam",
    icon: "pulse",
    title: "See which AI crawlers really come",
    blocks: [
      {
        kind: "p",
        text: "robots.txt says who may read your site, not who does. LogBeam's [AI crawler tracking](/features/ai-crawler-tracking) reads the requests your server serves and shows which AI crawlers came, which pages they read and why, and its [AI search report](/features/ai-search-analytics) shows the visitors ChatGPT, Claude and Perplexity send back.",
      },
      { kind: "p", text: "Read more about [AI crawlers](/glossary/ai-crawlers) and [llms.txt](/glossary/llms-txt)." },
    ],
  },
  questionsSection(AI_CRAWLER_FAQ),
];

export function aiCrawlerMetadata() {
  return toolMetadata(AI_CRAWLER_PAGE);
}

export function aiCrawlerJsonLd(env: Env): Record<string, unknown> {
  return toolJsonLd(AI_CRAWLER_PAGE, AI_CRAWLER_FAQ, env);
}
