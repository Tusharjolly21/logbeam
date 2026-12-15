import type { MarkId } from "@/lib/icons/brands";
import type { DocBlock, DocSection } from "./guides";

// Local, not imported from ./guides: the sitemap list imports this file, and guides.ts sits in that import cycle.
const p = (text: string): DocBlock => ({ kind: "p", text });
const code = (label: string, text: string): DocBlock => ({ kind: "code", label, code: text });

/**
 * /docs/agents/<slug>: LogBeam from inside an AI agent. Two jobs per agent: install LogBeam with the setup prompt
 * (Site settings, Install: lib/install/setup-prompt.ts) and ask about the numbers over MCP (/api/mcp, a token from
 * Settings, AI access: lib/ai-access-snippets.ts). Each agent's config format comes from its own docs, listed in
 * `sources` with the date they were read: those formats change often, so re-read them before editing.
 */

/** The MCP server's public address (mcpUrl() on logbeam.io). */
export const MCP_URL = "https://logbeam.io/api/mcp";
/** Stands in for a token; Settings, AI access shows the real one once, when it is made. */
export const TOKEN_PLACEHOLDER = "lb_at_…";

export interface AgentSource {
  label: string;
  url: string;
}

export interface AgentPage {
  /** /docs/agents/<slug>. */
  slug: string;
  /** "Claude Code". */
  name: string;
  mark: MarkId;
  /** True for agents that edit your code, so they can also install LogBeam. */
  codes: boolean;
  /** The page title, without " · LogBeam". Leads with what people type. */
  title: string;
  /** Meta description, at most 160 characters. */
  description: string;
  lead: string;
  /** Where to paste the setup prompt, for agents that edit code. */
  paste?: string;
  /** How to connect it to LogBeam's MCP server: numbered steps for the sign-in route, one section for a token. */
  connect: readonly DocBlock[];
  /** The agent's own docs the connect steps follow. */
  sources: readonly AgentSource[];
  /** ISO date the sources were read. */
  checked: string;
}

const CHECKED = "2026-12-12";

const tokenStep = (where: string): DocBlock =>
  p(
    `In LogBeam, open **Settings**, then **AI access**, and make a **New token** for the websites you want ${where} to see. **Read only** answers questions; **Read and add** can also add goals, funnels and chart notes when you ask. The token is shown once: copy it.`,
  );

export const AGENTS: readonly AgentPage[] = [
  {
    slug: "claude-code",
    name: "Claude Code",
    mark: "claude",
    codes: true,
    title: "Claude Code analytics: set up LogBeam and ask about your traffic",
    description: "Have Claude Code install privacy-friendly analytics in your project with one prompt, then connect it to LogBeam's MCP server and ask about your traffic.",
    lead: "Paste one prompt and Claude Code adds LogBeam to your project in the right place for its framework. Then connect it over MCP and ask about visitors, sources, funnels and revenue without leaving the terminal.",
    paste: "Open Claude Code in your project's folder and paste the prompt. It finds where the tag belongs for your framework, adds it, and tells you what it changed.",
    connect: [
      tokenStep("Claude Code"),
      p("Then run this once in a terminal, with your token in place of the placeholder:"),
      code("Terminal", `claude mcp add --transport http logbeam ${MCP_URL} \\\n  --header "Authorization: Bearer ${TOKEN_PLACEHOLDER}"`),
      p("Start a new session and ask a question. Run `/mcp` to see that LogBeam is connected."),
    ],
    sources: [{ label: "Claude Code: connect to MCP servers", url: "https://code.claude.com/docs/en/mcp" }],
    checked: CHECKED,
  },
  {
    slug: "cursor",
    name: "Cursor",
    mark: "cursor",
    codes: true,
    title: "Cursor analytics MCP: set up LogBeam and ask about your traffic",
    description: "Have Cursor's agent install privacy-friendly analytics in your project with one prompt, then add LogBeam's MCP server and ask about your traffic in chat.",
    lead: "Paste one prompt into Cursor's agent and it adds LogBeam where your framework expects it. Then add LogBeam's MCP server and ask about your traffic, funnels and revenue in the same chat.",
    paste: "Open your project in Cursor, start a chat with the agent and paste the prompt. It adds the tag in the right file and tells you what it changed.",
    connect: [
      tokenStep("Cursor"),
      p("Then add LogBeam to `~/.cursor/mcp.json` (or `.cursor/mcp.json` in one project), with your token in place of the placeholder:"),
      code("~/.cursor/mcp.json", JSON.stringify({ mcpServers: { logbeam: { url: MCP_URL, headers: { Authorization: `Bearer ${TOKEN_PLACEHOLDER}` } } } }, null, 2)),
      p("Keep a project's `.cursor/mcp.json` out of source control when the token is in it."),
    ],
    sources: [{ label: "Cursor's MCP docs (mcp.json)", url: "https://docs.grok.com/build/agents-window/mcp" }],
    checked: CHECKED,
  },
  {
    slug: "codex",
    name: "Codex",
    mark: "chatgpt",
    codes: true,
    title: "Codex analytics MCP: set up LogBeam and ask about your traffic",
    description: "Have OpenAI Codex install privacy-friendly analytics in your project with one prompt, then connect LogBeam's MCP server and ask about your traffic.",
    lead: "Paste one prompt into Codex and it adds LogBeam to your project for its framework. Then add LogBeam's MCP server to Codex's config and ask about your traffic from the CLI, the IDE extension or the ChatGPT desktop app.",
    paste: "Open Codex in your project and paste the prompt. It adds the tag where your framework expects it and reports what it changed.",
    connect: [
      tokenStep("Codex"),
      p("Add LogBeam to `~/.codex/config.toml`. Codex reads the token from an environment variable, so it never sits in the file:"),
      code("~/.codex/config.toml", `[mcp_servers.logbeam]\nurl = "${MCP_URL}"\nbearer_token_env_var = "LOGBEAM_TOKEN"`),
      code("Your shell profile", `export LOGBEAM_TOKEN="${TOKEN_PLACEHOLDER}"`),
      p("The Codex CLI, the IDE extension and the ChatGPT desktop app share this file, so one setup covers all three. In the CLI, `/mcp` lists the servers that are connected."),
    ],
    sources: [{ label: "Codex: Model Context Protocol", url: "https://developers.openai.com/codex/mcp" }],
    checked: CHECKED,
  },
  {
    slug: "github-copilot",
    name: "GitHub Copilot",
    mark: "githubcopilot",
    codes: true,
    title: "GitHub Copilot analytics MCP: set up LogBeam in VS Code",
    description: "Have GitHub Copilot's agent install privacy-friendly analytics in your project, then add LogBeam's MCP server in VS Code and ask about your traffic.",
    lead: "Paste one prompt into Copilot's agent in VS Code and it adds LogBeam to your project. Then add LogBeam as an MCP server and ask Copilot about your visitors, sources and revenue.",
    paste: "Open your project in VS Code, start a Copilot chat in agent mode and paste the prompt. It adds the tag in the right file and tells you what it changed.",
    connect: [
      tokenStep("Copilot"),
      p("In VS Code, run **Chat: Open Customizations** and pick **MCP Servers** to add a server, or put this in `.mcp.json` at the root of your workspace, with your token in place of the placeholder:"),
      code(".mcp.json", JSON.stringify({ mcpServers: { logbeam: { type: "http", url: MCP_URL, headers: { Authorization: `Bearer ${TOKEN_PLACEHOLDER}` } } } }, null, 2)),
      p("`.mcp.json` is meant to be shared with your team, so keep it out of source control while the token is in it, or add the same entry to your own Copilot configuration instead."),
    ],
    sources: [
      { label: "VS Code: add MCP servers", url: "https://code.visualstudio.com/docs/copilot/customization/mcp-servers" },
      { label: "VS Code: MCP configuration reference", url: "https://code.visualstudio.com/docs/copilot/reference/mcp-configuration" },
    ],
    checked: CHECKED,
  },
  {
    slug: "gemini-cli",
    name: "Gemini CLI",
    mark: "gemini",
    codes: true,
    title: "Gemini CLI analytics MCP: set up LogBeam and ask about your traffic",
    description: "Have Gemini CLI install privacy-friendly analytics in your project with one prompt, then add LogBeam's MCP server and ask about your traffic.",
    lead: "Paste one prompt into Gemini CLI and it adds LogBeam to your project for its framework. Then add LogBeam's MCP server to its settings and ask about your traffic from the terminal.",
    paste: "Run Gemini CLI in your project's folder and paste the prompt. It adds the tag where your framework expects it and reports what it changed.",
    connect: [
      tokenStep("Gemini CLI"),
      p("Add LogBeam to `~/.gemini/settings.json` (or `.gemini/settings.json` in one project), with your token in place of the placeholder:"),
      code("~/.gemini/settings.json", JSON.stringify({ mcpServers: { logbeam: { httpUrl: MCP_URL, headers: { Authorization: `Bearer ${TOKEN_PLACEHOLDER}` } } } }, null, 2)),
      p("Restart Gemini CLI, then run `/mcp` to see LogBeam's tools."),
    ],
    sources: [{ label: "Gemini CLI: MCP servers", url: "https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md" }],
    checked: CHECKED,
  },
  {
    slug: "claude",
    name: "Claude",
    mark: "claude",
    codes: false,
    title: "Connect Claude to your website analytics with LogBeam",
    description: "Add LogBeam as a custom connector in Claude on the web or desktop, sign in, and ask Claude about your traffic, sources, funnels and revenue. No token needed.",
    lead: "Add LogBeam as a connector in Claude, sign in, and pick your websites. Then ask Claude about your traffic, sources, funnels and revenue in plain words. No token to copy.",
    connect: [
      p(`In Claude on the web or in Claude Desktop, open **Customize**, then **Connectors**. Click **+ Add**, then **Add custom connector**, paste \`${MCP_URL}\` and click **Continue**. Keep **OAuth** as the sign-in method and click **Add**. On Team and Enterprise plans, an owner may need to add it for the organization first.`),
      p("Claude opens LogBeam: sign in and pick the websites Claude may see. Owners and admins see every connected app under **Settings**, **AI access** in LogBeam, and can disconnect it there."),
      p("In a chat, click **+**, then **Connectors**, turn LogBeam on, and ask a question."),
    ],
    sources: [{ label: "Claude: custom connectors using remote MCP", url: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp" }],
    checked: CHECKED,
  },
];

export const AGENTS_HUB = {
  path: "/docs/agents",
  title: "Use LogBeam from your AI agent",
  metaTitle: "Analytics MCP for Claude, Cursor, Codex and Copilot",
  description: "Install LogBeam with Claude Code, Cursor, Codex, Copilot or Gemini CLI in one prompt, then ask them, or Claude, about your traffic over MCP.",
  lead: "Your coding agent can install LogBeam for you from one prompt, and any MCP client can then answer questions from your numbers.",
} as const;

export const agentPath = (a: Pick<AgentPage, "slug">) => `${AGENTS_HUB.path}/${a.slug}`;

export function agent(slug: string): AgentPage | undefined {
  return AGENTS.find((a) => a.slug === slug);
}

/** The setup prompt's parts, as the picker on Site settings, Install offers them (SETUP_FEATURES). */
const PROMPT_PARTS = [
  "**The script**, in the place your framework expects it.",
  "**Add-ons**, if you pick them: Core Web Vitals, scroll depth, and site problems (pages not found, rage clicks, forms left half done).",
  "**Signed-in users**, so a visitor's history follows them once they log in.",
  "**Key events** such as sign-ups and checkouts, and the goals and funnel to count them.",
  "**Payments** and **AI crawlers**: the code part. You finish those two in the site's Revenue and AI crawler settings.",
];

/** The steps to install LogBeam with a coding agent. Numbered on the page. */
export function installSections(a: AgentPage): DocSection[] {
  if (!a.codes || !a.paste) return [];
  return [
    { id: "add-site", icon: "globe", title: "Add your website", blocks: [p("Sign up, then add your website by its domain. LogBeam makes the site's key and a setup prompt with that key already in it.")] },
    {
      id: "copy-prompt",
      icon: "file",
      title: "Copy the setup prompt",
      blocks: [
        p("Open the website's **Settings**, then **Install**. Tick what you want, then copy the prompt. It can cover:"),
        { kind: "list", items: PROMPT_PARTS },
        p("Parts that don't fit your site, such as payments on a site that sells nothing, are skipped by the agent."),
      ],
    },
    { id: "paste-prompt", icon: "code", title: `Paste it into ${a.name}`, blocks: [p(a.paste), p("The prompt also names the two addresses a Content Security Policy must allow, so the agent can add them if your site has one.")] },
    {
      id: "check",
      icon: "pulse",
      title: "Open your site",
      blocks: [p("Deploy the change and visit your site. The last step on the Install page turns green on the first visit, by itself. Visits from localhost are not counted, so check on the live site.")],
    },
  ];
}

const ASK: DocSection = {
  id: "ask",
  icon: "assistant",
  title: "What you can ask",
  blocks: [
    { kind: "list", items: ["Which pages got the most visitors this week, and where did they come from?", "Which source brought the most paying customers last month?", "Where do people drop out of the sign-up funnel?", "How much traffic do ChatGPT and Perplexity send us?", "Add a goal for the /thanks page."] },
    {
      kind: "table",
      head: ["Tools", "What they answer"],
      rows: [
        ["get_traffic_overview, get_top_pages, get_traffic_sources", "Visitors, page views, sessions, bounce rate and visit time, the top pages and sources, with the change from the period before."],
        ["get_breakdown, get_custom_events, get_recent_visitors", "Any report by country, device, browser, campaign and more; your events; the latest visitors."],
        ["get_live_visitors", "Who is on your site right now, the page each person is on and where they are going next."],
        ["get_goals, get_funnels, get_revenue", "Conversions, drop-off and time to finish; revenue by source, campaign or landing page."],
        ["get_ai_traffic, get_google_search", "Visits from AI assistants and AI crawler reads; Google Search keywords when Search Console is connected."],
        ["create_goal, create_funnel, add_note", "When you allow adding: set things up for you. They never delete or edit anything."],
      ],
    },
  ],
};

const LIMITS: DocSection = {
  id: "limits",
  icon: "lock",
  title: "What it can and cannot do",
  blocks: [
    {
      kind: "list",
      items: [
        "It only sees the websites you picked for it.",
        "Nothing it does deletes or edits data. Goals, funnels and notes it adds look like any others, and you can delete them on the dashboard.",
        "A token stops working when it expires, when it is revoked, or when the person who made it leaves the workspace.",
      ],
    },
    p("More on the MCP server: [Ask Claude about your traffic](/features/mcp-analytics)."),
  ],
};

/** Every section of an agent's page, in order. The first `numbered` are the install steps. */
export function agentSections(a: AgentPage): { sections: DocSection[]; numbered: number } {
  const install = installSections(a);
  const connect: DocSection = { id: "connect", icon: "key", title: a.codes ? `Ask ${a.name} about your traffic` : "Connect Claude to LogBeam", blocks: a.connect };
  return { sections: [...install, connect, ASK, LIMITS], numbered: install.length };
}
