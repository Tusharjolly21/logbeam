import { list, p, type GlossaryTerm } from "./types";

/**
 * AI and search. Rules from lib/stats/ai-sources.ts (assistant hosts), services/crawlerd (crawler reports),
 * lib/search-console (Google's generativeAi scope: AI Overviews and AI Mode together, from 2026-05-18) and the
 * MCP server (packages/mcp, /api/mcp).
 */
export const AI_TERMS: readonly GlossaryTerm[] = [
  {
    slug: "ai-referral-traffic",
    term: "AI referral traffic",
    category: "ai",
    icon: "assistant",
    question: "What is AI referral traffic?",
    description: "AI referral traffic is visits from links inside AI assistants such as ChatGPT, Perplexity, Claude and Gemini. How it is recognised and how to measure it.",
    definition: "AI referral traffic is visits that come from links inside AI assistants, such as ChatGPT, Perplexity, Claude, Gemini and Copilot, when they cite or recommend a page.",
    sections: [
      {
        id: "how-recognised",
        icon: "link",
        title: "How it is recognised",
        blocks: [
          p("When someone clicks a link in an assistant's answer, the browser usually sends the assistant's address as the [referrer](/glossary/referrer), such as `chatgpt.com` or `perplexity.ai`. Some assistants also add `utm_source=chatgpt.com` to their links. Visits from assistant apps can arrive without either and land in direct traffic."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam reports it",
        blocks: [
          list(
            "LogBeam knows the web addresses of the main assistants (ChatGPT, Perplexity, Claude, Gemini, Copilot, Grok, DeepSeek, Mistral's Le Chat and others) and groups their visits under the **AI assistants** [channel](/glossary/traffic-channels).",
            "The **AI search** page shows which assistants send visitors and which pages they land on, with goals and revenue on the same sources.",
            "Nothing extra to install: it works from the referrer every visit already has.",
          ),
          p("Links from Google's AI Overviews come from google.com like any search result. To measure those, see [AI Overviews](/glossary/ai-overviews)."),
        ],
      },
    ],
    related: ["ai-crawlers", "ai-overviews", "traffic-channels"],
  },
  {
    slug: "ai-crawlers",
    term: "AI crawlers",
    category: "ai",
    icon: "bot",
    question: "What are AI crawlers?",
    description: "AI crawlers are bots that read web pages for AI companies, such as GPTBot, ClaudeBot and PerplexityBot. Why analytics scripts miss them and how to see them.",
    definition: "AI crawlers are bots that read web pages for AI companies, to train models or to answer questions with fresh results. Examples are OpenAI's GPTBot, Anthropic's ClaudeBot and PerplexityBot.",
    sections: [
      {
        id: "why-invisible",
        icon: "eye",
        title: "Why your analytics does not see them",
        blocks: [
          p("Crawlers fetch the page's HTML and do not run its JavaScript, so a tracking script never fires for them. The only place they show up is your server or CDN, in the requests it served."),
          p("Each crawler names itself in its user agent, and most respect `robots.txt`, so you can allow or block them by name. The free [AI crawler checker](/tools/ai-crawler-checker) shows which ones your robots.txt lets in."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "bot",
        title: "How LogBeam shows them",
        blocks: [
          p("Your server, CDN or edge function sends LogBeam the requests it served, with a secret crawler key. LogBeam keeps only requests whose user agent belongs to a known AI crawler, drops the query string, and throws the rest away. The **AI crawlers** page then shows which crawlers read which pages, and how often."),
          p("Next to [AI referral traffic](/glossary/ai-referral-traffic), that lets you follow a page from being read by a crawler to being linked in an answer. See [AI crawler tracking](/features/ai-crawler-tracking)."),
        ],
      },
    ],
    related: ["ai-referral-traffic", "llms-txt", "ai-overviews"],
  },
  {
    slug: "ai-overviews",
    term: "AI Overviews",
    category: "ai",
    icon: "globe",
    question: "What are Google AI Overviews?",
    description: "AI Overviews are the AI-written answers at the top of some Google results. How to measure their impressions and clicks with Search Console and LogBeam.",
    definition: "AI Overviews are the AI-written summaries Google shows at the top of some search results, with links to the pages they draw on. AI Mode is Google's separate conversational search built on the same idea.",
    sections: [
      {
        id: "measuring",
        icon: "help",
        title: "Why they are hard to measure",
        blocks: [
          p("A click from an AI Overview arrives from google.com, exactly like a click on a normal result, so analytics scripts cannot tell them apart. The numbers live in Google Search Console, which reports impressions and clicks for AI Overviews and AI Mode together, separately from all of Google Search. Google keeps those AI numbers from 18 May 2026 on, and gives no average position for them."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam shows them",
        blocks: [
          p("Connect Google Search Console to a site and LogBeam reads it live when you open a report: the **Google search** page shows keywords, pages, countries and devices for all of Google Search and for its AI answers, and the AI search page adds a card for Google's AI answers next to the [AI referral traffic](/glossary/ai-referral-traffic) from assistants. See [AI search analytics](/features/ai-search-analytics)."),
        ],
      },
    ],
    related: ["ai-referral-traffic", "ai-crawlers", "traffic-channels"],
  },
  {
    slug: "model-context-protocol",
    term: "Model Context Protocol (MCP)",
    category: "ai",
    icon: "assistant",
    question: "What is the Model Context Protocol?",
    description: "The Model Context Protocol (MCP) is an open standard that lets AI assistants use outside tools and data. What an MCP server is and how it works.",
    definition: "The Model Context Protocol (MCP) is an open standard for connecting AI assistants to outside tools and data. An MCP server offers tools, and assistants such as Claude, Claude Code and Cursor can call them while answering.",
    sections: [
      {
        id: "how",
        icon: "server",
        title: "How it works",
        blocks: [
          p("An MCP server describes the tools it offers, such as \"get the top pages for a date range\". When you ask a question, the assistant decides which tools to call, reads the answers, and writes a reply from real data instead of guessing."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "assistant",
        title: "LogBeam's MCP server",
        blocks: [
          p("LogBeam has an MCP server, so you can ask about your analytics in plain words: \"Which source brought the most paying customers last month?\" In Claude, add LogBeam as a custom connector with the server address `https://logbeam.io/api/mcp` and sign in. For Claude Code, Cursor and other clients, create a token on the AI access page and add it to the client's settings."),
          p("See [MCP analytics](/features/mcp-analytics)."),
        ],
      },
    ],
    related: ["llms-txt", "ai-referral-traffic", "custom-events"],
  },
  {
    slug: "llms-txt",
    term: "llms.txt",
    category: "ai",
    icon: "file",
    question: "What is llms.txt?",
    description: "llms.txt is a proposed Markdown file at a site's root that summarises the site for AI assistants. What goes in it, and how to see which crawlers fetch it.",
    definition: "llms.txt is a proposed convention (from llmstxt.org): a Markdown file at `/llms.txt` that tells AI assistants what a site is about and links to its most useful pages.",
    sections: [
      {
        id: "what-goes-in",
        icon: "note",
        title: "What goes in it",
        blocks: [
          list(
            "A heading with the site's name, and a one-line summary in a quote block.",
            "A few short paragraphs of context.",
            "Sections of links to the pages that matter most, each with a one-line description.",
          ),
          p("It is a proposal, not a standard: no AI company has promised to read it. It is cheap to add, and it doubles as a clean summary of your site."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "bot",
        title: "Seeing who reads it",
        blocks: [
          p("Because crawlers do not run JavaScript, only your server knows when `/llms.txt` is fetched. Send your server's requests to LogBeam's [AI crawler](/glossary/ai-crawlers) report and it shows which AI crawlers fetched the file, like any other page. LogBeam publishes its own at `logbeam.io/llms.txt`."),
        ],
      },
    ],
    related: ["ai-crawlers", "model-context-protocol", "ai-referral-traffic"],
  },
];
