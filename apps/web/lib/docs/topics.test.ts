import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REVENUE_LIMITS, SERVER_EVENT_LIMITS } from "@logbeam/shared";
import { PROVIDER_GUIDES } from "@/app/dashboard/[siteId]/settings/payment-providers";
import { SOURCE_GUIDES } from "@/app/dashboard/[siteId]/settings/import/guides";
import { parseInline } from "@/lib/inline-text";
import { publicPages } from "@/lib/marketing/public-pages";
import { ASSISTANTS } from "@/lib/ai-search/assistants";
import { collectorUrl } from "@/lib/sites-core";
import { channelOf } from "@/lib/stats/channels";
import type { DocBlock } from "./guides";
import { topicMetadata } from "./seo";
import { COLLECTOR, topic, topicPath, TOPICS } from "./topics";

const texts = (b: DocBlock): string[] => (b.kind === "p" ? [b.text] : b.kind === "list" ? [...b.items] : b.kind === "table" ? b.rows.flat() : [b.code]);
/** The collector's body cap for server endpoints, read from its source (another workspace, not imported). */
const MAX_SERVER_BODY_BYTES = Number(
  /MAX_SERVER_BODY_BYTES = (\d+) \* 1024/.exec(readFileSync(new URL("../../../collector/src/server-key.ts", import.meta.url), "utf8"))![1]!,
) * 1024;
const pageText = (slug: string) => topic(slug)!.sections.flatMap((s) => [s.title, ...s.blocks.flatMap(texts)]).join("\n");

describe("docs topic pages", () => {
  it("have unique slugs and sections, and a page each in the sitemap", () => {
    expect(new Set(TOPICS.map((t) => t.slug)).size).toBe(TOPICS.length);
    const pages = publicPages().map((p) => p.path);
    for (const t of TOPICS) {
      expect(pages).toContain(topicPath(t));
      expect(topic(t.slug)).toBe(t);
      expect(new Set(t.sections.map((s) => s.id)).size).toBe(t.sections.length);
      expect(t.numbered).toBeLessThanOrEqual(t.sections.length);
    }
    expect(topic("nope")).toBeUndefined();
  });

  it("send API calls to the collector the script uses", () => {
    expect(collectorUrl({})).toBe(COLLECTOR);
    const api = pageText("server-api");
    expect(api).toContain(`${COLLECTOR}/v1/server-events`);
    expect(api).toContain(`${COLLECTOR}/v1/revenue`);
  });

  it("state the limits the collector enforces", () => {
    const api = pageText("server-api");
    expect(SERVER_EVENT_LIMITS.maxEventsPerBatch).toBe(100);
    expect(REVENUE_LIMITS.maxEventsPerBatch).toBe(100);
    expect(api).toContain("Up to 100 events per request");
    expect(api).toContain("Up to 100 payments per request");
    expect(api).toContain(`up to ${SERVER_EVENT_LIMITS.maxBackfillDays} days back`);
    expect(api).toContain(`up to ${REVENUE_LIMITS.maxBackfillDays} days back`);
    expect(api).toContain(`over ${MAX_SERVER_BODY_BYTES / 1024} KB`);
    expect(api).toContain(`Up to ${SERVER_EVENT_LIMITS.maxIdLength} characters`);
  });

  it("show every payment provider with the events its settings page asks for", () => {
    const t = topic("revenue")!;
    for (const [id, g] of Object.entries(PROVIDER_GUIDES)) {
      const s = t.sections.find((x) => x.id === `provider-${id}`);
      expect(s, id).toBeDefined();
      const body = s!.blocks.flatMap(texts).join("\n");
      for (const e of g.events) expect(body).toContain(`\`${e}\``);
      expect(body).toContain(g.checkout);
    }
  });

  it("show every import source with the steps its settings page shows", () => {
    const t = topic("imports")!;
    for (const [id, g] of Object.entries(SOURCE_GUIDES)) {
      const s = t.sections.find((x) => x.id === `from-${id}`);
      expect(s, id).toBeDefined();
      for (const step of g.steps) expect(s!.blocks.flatMap(texts)).toContain(step);
      expect(t.title).toContain(g.name);
    }
  });

  it("AI traffic: lists every assistant LogBeam recognises, and the channel really counts what the page says", () => {
    const t = topic("ai-traffic")!;
    const table = t.sections.find((s) => s.id === "assistants")!.blocks.find((b) => b.kind === "table");
    expect(table && table.kind === "table" && table.rows.map((r) => r[0])).toEqual(ASSISTANTS.map((a) => a.name));
    const ai = (referrer: string, utmSource = "") => channelOf({ referrer, utmSource, utmMedium: "" });
    expect(ai("perplexity.ai")).toBe("ai");
    expect(ai("claude.ai")).toBe("ai");
    expect(ai("", "chatgpt.com")).toBe("ai");
    expect(pageText("ai-traffic")).toContain("Perplexity and Claude included");
  });

  it("AI traffic: the GA4 regex catches each assistant host it names", () => {
    const block = topic("ai-traffic")!.sections.find((s) => s.id === "ga4")!.blocks.find((b) => b.kind === "code");
    const re = new RegExp(block!.kind === "code" ? block!.code : "^$");
    for (const host of ["chatgpt.com", "perplexity.ai", "www.perplexity.ai", "claude.ai", "gemini.google.com", "copilot.microsoft.com", "chat.deepseek.com", "grok.com", "meta.ai", "chat.mistral.ai"]) expect(re.test(host), host).toBe(true);
    for (const host of ["google.com", "news.ycombinator.com", "chatgptcom.example"]) expect(re.test(host), host).toBe(false);
  });

  it("link only to public pages", () => {
    const pages = new Set(publicPages().map((p) => p.path));
    for (const t of TOPICS)
      for (const s of t.sections)
        for (const b of s.blocks) for (const x of texts(b)) for (const r of parseInline(x)) if (r.kind === "link") expect(pages.has(r.href.split("#")[0]!), `${t.slug}: ${r.href}`).toBe(true);
  });

  it("have indexable metadata that fits a search result", () => {
    for (const t of TOPICS) {
      const m = topicMetadata(t);
      expect(m.alternates?.canonical).toBe(topicPath(t));
      expect(m.robots).toEqual({ index: true, follow: true });
      expect(t.description.length).toBeLessThanOrEqual(160);
    }
  });
});
