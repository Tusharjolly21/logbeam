import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { setupSnippets } from "@/lib/ai-access-snippets";
import { BRAND_ICON_DATA } from "@/lib/icons/brand-icons.generated";
import { parseInline } from "@/lib/inline-text";
import { SETUP_FEATURES } from "@/lib/install/setup-prompt";
import { ACCESS_CHOICES, mcpUrl } from "@/lib/mcp-core";
import { publicPages } from "@/lib/marketing/public-pages";
import { agent, agentPath, AGENTS, AGENTS_HUB, agentSections, MCP_URL, TOKEN_PLACEHOLDER } from "./agents";
import { agentMetadata, agentsHubMetadata } from "./seo";
import type { DocBlock } from "./guides";

const texts = (b: DocBlock): string[] => (b.kind === "p" ? [b.text] : b.kind === "list" ? [...b.items] : b.kind === "table" ? b.rows.flat() : [b.code]);
const pageText = (slug: string) => agentSections(agent(slug)!).sections.flatMap((s) => [s.title, ...s.blocks.flatMap(texts)]).join("\n");
const toolsDir = new URL("../../../../packages/mcp/src/tools/", import.meta.url);
/** Every tool the MCP server registers (registerTool("name", ...)). */
const mcpTools = new Set(
  readdirSync(toolsDir)
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
    .flatMap((f) => [...readFileSync(new URL(f, toolsDir), "utf8").matchAll(/registerTool\(\s*"([a-z_]+)"/g)].map((m) => m[1]!)),
);

describe("AI agent pages", () => {
  it("have unique slugs, a page each in the sitemap and a bundled logo", () => {
    expect(new Set(AGENTS.map((a) => a.slug)).size).toBe(AGENTS.length);
    const pages = publicPages().map((p) => p.path);
    expect(pages).toContain(AGENTS_HUB.path);
    for (const a of AGENTS) {
      expect(pages).toContain(agentPath(a));
      expect(agent(a.slug)).toBe(a);
      expect(a.mark in BRAND_ICON_DATA).toBe(true);
    }
    expect(agent("nope")).toBeUndefined();
  });

  it("point at the MCP server the app serves", () => {
    expect(mcpUrl({ LOGBEAM_APP_URL: "https://logbeam.io" })).toBe(MCP_URL);
    expect(TOKEN_PLACEHOLDER.startsWith("lb_at_")).toBe(true);
  });

  it("give the same Claude Code and Cursor setup the AI access page shows", () => {
    const app = setupSnippets({ access: "read", secret: TOKEN_PLACEHOLDER, mcpUrl: MCP_URL, notesUrl: "", siteIds: [] });
    const flat = (s: string) => s.replace(/\\\n\s*/g, "").replace(/\s+/g, " ");
    expect(flat(pageText("claude-code"))).toContain(flat(app.find((s) => s.key === "claude")!.text));
    expect(pageText("cursor")).toContain(app.find((s) => s.key === "cursor")!.text);
  });

  it("name the token levels by the labels the app uses", () => {
    for (const a of AGENTS.filter((x) => x.codes)) {
      const t = pageText(a.slug);
      for (const label of ACCESS_CHOICES.filter((c) => c.value !== "notes").map((c) => c.label)) expect(t, a.slug).toContain(`**${label}**`);
    }
  });

  it("only name MCP tools the server has", () => {
    const named = [...pageText("claude-code").matchAll(/\b((?:get|create|add|list)_[a-z_]+)\b/g)].map((m) => m[1]!);
    expect(named.length).toBeGreaterThan(5);
    for (const n of named) expect(mcpTools.has(n), n).toBe(true);
  });

  it("number the install steps for coding agents only, and describe every setup prompt part", () => {
    for (const a of AGENTS) {
      const { sections, numbered } = agentSections(a);
      expect(numbered).toBe(a.codes ? 4 : 0);
      expect(new Set(sections.map((s) => s.id)).size).toBe(sections.length);
    }
    // The prompt's picker: script, three add-ons, signed-in users, events, payments, crawlers.
    expect(SETUP_FEATURES).toEqual(["script", "vitals", "scroll", "problems", "identify", "events", "revenue", "crawlers"]);
  });

  it("link only to public pages", () => {
    const pages = new Set(publicPages().map((p) => p.path));
    for (const a of AGENTS)
      for (const s of agentSections(a).sections)
        for (const b of s.blocks) for (const t of texts(b)) for (const r of parseInline(t)) if (r.kind === "link") expect(pages.has(r.href.split("#")[0]!), `${a.slug}: ${r.href}`).toBe(true);
  });

  it("cite each agent's own https docs and when they were read", () => {
    for (const a of AGENTS) {
      expect(a.sources.length).toBeGreaterThan(0);
      for (const s of a.sources) expect(s.url.startsWith("https://")).toBe(true);
      expect(a.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("have indexable metadata that fits a search result", () => {
    for (const a of AGENTS) {
      const m = agentMetadata(a);
      expect(m.alternates?.canonical).toBe(agentPath(a));
      expect(m.robots).toEqual({ index: true, follow: true });
      expect(a.description.length).toBeLessThanOrEqual(160);
      expect(a.title).toContain(a.name);
    }
    expect(agentsHubMetadata().alternates?.canonical).toBe(AGENTS_HUB.path);
    expect(AGENTS_HUB.description.length).toBeLessThanOrEqual(160);
  });
});
