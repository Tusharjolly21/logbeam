import { describe, expect, it } from "vitest";
import { MemoryCrawlerStats } from "../crawlers/memory";
import type { CrawlerPageRow } from "../crawlers/types";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "../stats/memory";
import type { AiReferralRow } from "../stats/types";
import { ASSISTANTS, assistantForHost, unclaimedHosts } from "./assistants";
import { loadAiSearch } from "./load";
import { buildAiSearchReport } from "./report";

const crawl = (path: string, provider: string, purpose: CrawlerPageRow["purpose"], requests: number): CrawlerPageRow => ({ path, provider, purpose, requests });
const visit = (host: string, path: string, visitors: number): AiReferralRow => ({ host, path, visitors, pageviews: visitors * 2 });

describe("assistants", () => {
  it("claims every AI host the referral query counts, once", () => {
    expect(unclaimedHosts()).toEqual([]);
    const all = ASSISTANTS.flatMap((a) => a.hosts);
    expect(new Set(all).size).toBe(all.length);
  });

  it("matches hosts and their subdomains", () => {
    expect(assistantForHost("chatgpt.com")?.provider).toBe("OpenAI");
    expect(assistantForHost("www.perplexity.ai")?.name).toBe("Perplexity");
    expect(assistantForHost("Claude.ai")?.id).toBe("claude");
    expect(assistantForHost("notchatgpt.com")).toBeNull();
  });
});

describe("buildAiSearchReport", () => {
  const report = buildAiSearchReport({
    crawls: {
      current: [
        crawl("/pricing", "OpenAI", "fetch", 40),
        crawl("/pricing", "OpenAI", "training", 10),
        crawl("/pricing", "Anthropic", "fetch", 20),
        crawl("/docs", "Anthropic", "indexing", 30),
        crawl("/docs", "Perplexity", "fetch", 25),
        crawl("/about", "Amazon", "general", 5),
      ],
      previous: [crawl("/pricing", "OpenAI", "fetch", 20), crawl("/docs", "Anthropic", "indexing", 30)],
    },
    referrals: {
      current: [visit("chatgpt.com", "/pricing", 12), visit("claude.ai", "/pricing", 3), visit("chat.openai.com", "/blog", 4)],
      previous: [visit("chatgpt.com", "/pricing", 5), visit("perplexity.ai", "/docs", 6)],
    },
  });

  it("adds up the three steps", () => {
    expect(report.totals).toEqual({
      crawled: 45,
      live: 85,
      previousCrawled: 30,
      previousLive: 20,
      visits: 19,
      previousVisits: 11,
      pagesRead: 3,
      pagesCited: 2,
      clickThrough: 19 / 85,
    });
    expect(report.crawlerTracking).toBe(true);
  });

  it("joins pages across both sides", () => {
    expect(report.pages.map((p) => [p.path, p.status])).toEqual([
      ["/pricing", "cited"],
      ["/blog", "visited"],
      ["/docs", "read"],
      ["/about", "read"],
    ]);
    expect(report.pages[0]).toMatchObject({ crawled: 10, live: 60, visits: 15, previousVisits: 5, readers: ["OpenAI", "Anthropic"], senders: ["chatgpt", "claude"] });
  });

  it("joins companies: crawls by provider, visits by the provider's assistants", () => {
    expect(report.providers.map((p) => [p.provider, p.crawled, p.live, p.visits, p.previousVisits, p.assistants])).toEqual([
      ["OpenAI", 10, 40, 16, 5, ["chatgpt"]],
      ["Anthropic", 30, 20, 3, 0, ["claude"]],
      ["Perplexity", 0, 25, 0, 6, []],
      ["Amazon", 5, 0, 0, 0, []],
    ]);
  });

  it("lists rising pages and pages AI reads live but rarely links to", () => {
    expect(report.rising.map((p) => p.path)).toEqual(["/pricing", "/blog"]);
    expect(report.unlinked.map((p) => p.path)).toEqual(["/docs"]);
  });

  it("compares a page's visits with the site's own rate of visits per live read", () => {
    const r = buildAiSearchReport({
      crawls: { current: [crawl("/a", "OpenAI", "fetch", 100), crawl("/b", "OpenAI", "fetch", 100), crawl("/c", "OpenAI", "fetch", 4)], previous: [] },
      // 40 visits per 100 live reads overall: /b's 5 is well under the 40 its reads predict, /c has too few reads to judge.
      referrals: { current: [visit("chatgpt.com", "/a", 75), visit("chatgpt.com", "/b", 5)], previous: [] },
    });
    expect(r.unlinked.map((p) => p.path)).toEqual(["/b"]);
  });

  it("works without crawler tracking", () => {
    const r = buildAiSearchReport({ crawls: { current: [], previous: [] }, referrals: { current: [visit("perplexity.ai", "/", 2)], previous: [] } });
    expect(r.crawlerTracking).toBe(false);
    expect(r.totals.clickThrough).toBeNull();
    expect(r.pages[0]).toMatchObject({ path: "/", status: "visited", senders: ["perplexity"] });
  });
});

describe("aiReferrals and loadAiSearch on memory stores", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const base = { site_id: "s", type: "pageview" as const, name: "page_view", host: "example.com", utm: {}, country: "US", device: "desktop", browser: "Chrome", os: "macOS", props: "{}" };
  let n = 0;
  const view = (visitor: string, ts: string, path: string, referrer: string): StoredEvent => ({ ...base, event_id: `e${++n}`, visitor_id: visitor, ts, path, referrer });
  const events: StoredEvent[] = [
    view("a", "2026-12-08T09:00:00Z", "/pricing", "chatgpt.com"),
    view("a", "2026-12-08T09:01:00Z", "/signup", "example.com"),
    // Same visitor, same day: still one visit, entered from ChatGPT.
    view("a", "2026-12-08T10:00:00Z", "/docs", "www.google.com"),
    view("b", "2026-12-08T09:00:00Z", "/docs", "www.perplexity.ai"),
    view("c", "2026-12-08T09:00:00Z", "/", "www.google.com"),
    view("d", "2026-12-07T09:00:00Z", "/pricing", "chatgpt.com"),
  ];
  const stats = new MemoryStats(events);

  it("counts visits by AI host and landing page", async () => {
    const today = resolveRange({ range: "today" }, now);
    expect(await stats.aiReferrals("s", today, 10)).toEqual([
      { host: "chatgpt.com", path: "/pricing", visitors: 1, pageviews: 3 },
      { host: "www.perplexity.ai", path: "/docs", visitors: 1, pageviews: 1 },
    ]);
    expect(await stats.aiReferrals("s", today, 1)).toHaveLength(1);
  });

  it("loads both periods and keeps going when crawler data fails", async () => {
    const today = resolveRange({ range: "today" }, now);
    const yesterday = resolveRange({ range: "yesterday" }, now);
    const crawlers = new MemoryCrawlerStats([{ eventId: "c1", siteId: "s", ts: "2026-12-08T08:00:00Z", host: "example.com", path: "/pricing", provider: "OpenAI", crawler: "ChatGPT-User", purpose: "fetch" }]);
    const r = await loadAiSearch(stats, crawlers, "s", today, yesterday);
    expect(r.totals).toMatchObject({ live: 1, visits: 2, previousVisits: 1 });
    const errors: unknown[] = [];
    const failing = { pages: async () => Promise.reject(new Error("no table")) };
    const r2 = await loadAiSearch(stats, failing, "s", today, yesterday, (e) => errors.push(e));
    expect(r2.crawlerTracking).toBe(false);
    expect(r2.totals.visits).toBe(2);
    expect(errors).toHaveLength(2);
  });
});

describe("MemoryCrawlerStats.pages", () => {
  it("groups by path, provider and purpose, counting retried ids once", async () => {
    const e = (id: string, path: string, provider: string, purpose: CrawlerPageRow["purpose"], host = "example.com") => ({ eventId: id, siteId: "s", ts: "2026-12-08T08:00:00Z", host, path, provider, crawler: "x", purpose });
    const stats = new MemoryCrawlerStats([e("1", "/a", "OpenAI", "fetch"), e("1", "/a", "OpenAI", "fetch"), e("2", "/a", "OpenAI", "fetch", "www.example.com"), e("3", "/b", "Anthropic", "training")]);
    const range = resolveRange({ range: "today" }, new Date("2026-12-08T12:00:00Z"));
    expect(await stats.pages("s", range, 10)).toEqual([crawl("/a", "OpenAI", "fetch", 2), crawl("/b", "Anthropic", "training", 1)]);
  });
});
