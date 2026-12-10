import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { CHANNEL_LABELS, CHANNELS, channelOf, channelSql, isChannel, type ChannelInput } from "./channels";
import { demoEvents } from "./demo";
import { MemoryStats } from "./memory";

const visit = (over: Partial<ChannelInput>): ChannelInput => ({ referrer: "", utmSource: "", utmMedium: "", ...over });

describe("channelOf", () => {
  it.each([
    [{}, "direct"],
    [{ referrer: "www.google.com" }, "organic_search"],
    [{ referrer: "google.co.in" }, "organic_search"],
    [{ referrer: "duckduckgo.com" }, "organic_search"],
    [{ utmSource: "google", utmMedium: "cpc" }, "paid_search"],
    [{ referrer: "www.bing.com", utmMedium: "PPC" }, "paid_search"],
    [{ utmSource: "facebook", utmMedium: "paid_social" }, "paid_social"],
    [{ referrer: "t.co", utmMedium: "cpm" }, "paid_social"],
    [{ utmSource: "youtube", utmMedium: "cpv" }, "paid_social"],
    [{ utmSource: "carbon", utmMedium: "display" }, "paid_other"],
    [{ utmSource: "partner", utmMedium: "ads" }, "paid_other"],
    [{ utmSource: "weekly", utmMedium: "email" }, "email"],
    [{ utmSource: "Newsletter" }, "email"],
    [{ referrer: "mail.google.com" }, "email"],
    [{ utmSource: "someblog", utmMedium: "affiliate" }, "affiliates"],
    [{ referrer: "chatgpt.com" }, "ai"],
    [{ referrer: "www.perplexity.ai" }, "ai"],
    [{ utmSource: "chatgpt.com" }, "ai"],
    [{ referrer: "www.youtube.com" }, "organic_video"],
    [{ utmSource: "launch", utmMedium: "video" }, "organic_video"],
    [{ referrer: "t.co" }, "organic_social"],
    [{ referrer: "old.reddit.com" }, "organic_social"],
    [{ referrer: "news.ycombinator.com" }, "organic_social"],
    [{ utmSource: "x" }, "organic_social"],
    [{ utmSource: "partner", utmMedium: "social" }, "organic_social"],
    [{ referrer: "github.com" }, "referral"],
    [{ utmSource: "partner", utmMedium: "referral" }, "referral"],
    [{ utmSource: "spring-launch" }, "other_campaign"],
    [{ utmMedium: "qr" }, "other_campaign"],
  ] as const)("%o is %s", (input, expected) => {
    expect(channelOf(visit(input))).toBe(expected);
  });

  it("does not match a host that only ends with the same letters", () => {
    expect(channelOf(visit({ referrer: "notgoogle.com" }))).toBe("referral");
    expect(channelOf(visit({ referrer: "myt.co" }))).toBe("referral");
  });
});

describe("channel labels", () => {
  it("names every channel and knows its ids", () => {
    for (const c of CHANNELS) expect(CHANNEL_LABELS[c].length).toBeGreaterThan(0);
    expect(isChannel("organic_search")).toBe(true);
    expect(isChannel("Organic search")).toBe(false);
  });
});

describe("channelSql", () => {
  const sql = channelSql("ref", "src", "med");

  it("is one multiIf over the three inputs, ending in direct", () => {
    expect(sql.startsWith("multiIf(")).toBe(true);
    expect(sql.endsWith("'direct')")).toBe(true);
    for (const c of CHANNELS.filter((c) => c !== "direct")) expect(sql).toContain(`'${c}'`);
  });

  it("holds no query parameter braces and no quotes beyond its own literals", () => {
    expect(sql).not.toContain("{");
    expect(sql).not.toMatch(/\\/);
  });
});

describe("channel breakdown in the memory store", () => {
  it("groups each visit by its first page view, so totals match sources", async () => {
    const now = new Date("2026-12-04T15:30:00Z");
    const stats = new MemoryStats(demoEvents("demo", now));
    const range = resolveRange({ range: "30d" }, now);
    const channels = await stats.breakdown("demo", range, "channel", 50);
    const sources = await stats.breakdown("demo", range, "source", 500);
    expect(channels.every((r) => isChannel(r.key))).toBe(true);
    expect(channels.length).toBeGreaterThan(2);
    const total = (rows: { visitors: number }[]) => rows.reduce((n, r) => n + r.visitors, 0);
    expect(total(channels)).toBe(total(sources));
  });
});
