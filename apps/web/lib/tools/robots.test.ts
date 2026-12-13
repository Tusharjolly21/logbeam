import { describe, expect, it } from "vitest";
import { BRAND_ICON_DATA } from "@/lib/icons/brand-icons.generated";
import { AI_CRAWLER_TOKENS, checkRobots, EXAMPLE_ROBOTS, isAllowed, parseRobots, patternMatches, robotsUrl, rulesFor, summarize, toPath } from "./robots";

const verdict = (text: string, token: string, page = "/") => checkRobots(text, page).find((v) => v.crawler.token === token)!;

describe("parseRobots", () => {
  it("groups consecutive user-agent lines and skips comments, blank lines and other fields", () => {
    const groups = parseRobots("# hi\nUser-agent: GPTBot\nuser-agent: ClaudeBot # both\nDisallow: /\n\nSitemap: https://x.com/s.xml\nUser-Agent: *\nAllow: /\nCrawl-delay: 5\n");
    expect(groups).toEqual([
      { agents: ["gptbot", "claudebot"], rules: [{ allow: false, path: "/" }] },
      { agents: ["*"], rules: [{ allow: true, path: "/" }] },
    ]);
  });

  it("reads an empty Disallow as allowing everything", () => {
    expect(parseRobots("User-agent: *\nDisallow:\n")).toEqual([{ agents: ["*"], rules: [] }]);
  });

  it("accepts Windows line endings", () => {
    expect(parseRobots("User-agent: GPTBot\r\nDisallow: /\r\n")[0]!.rules).toEqual([{ allow: false, path: "/" }]);
  });
});

describe("rulesFor", () => {
  const groups = parseRobots("User-agent: GPTBot/1.1\nDisallow: /a\n\nUser-agent: *\nDisallow: /b\n\nUser-agent: gptbot\nDisallow: /c\n");

  it("merges every group that names the crawler, case-insensitively, ignoring a version", () => {
    expect(rulesFor(groups, "GPTBot")).toEqual({ source: "named", rules: [{ allow: false, path: "/a" }, { allow: false, path: "/c" }] });
  });

  it("falls back to the * group, and to no rules at all", () => {
    expect(rulesFor(groups, "ClaudeBot")).toEqual({ source: "everyone", rules: [{ allow: false, path: "/b" }] });
    expect(rulesFor(parseRobots("User-agent: GPTBot\nDisallow: /\n"), "ClaudeBot")).toEqual({ source: "none", rules: [] });
  });

  it("does not treat a longer name as a match", () => {
    expect(rulesFor(parseRobots("User-agent: Claude-SearchBot\nDisallow: /\n"), "ClaudeBot").source).toBe("none");
  });
});

describe("patternMatches and isAllowed", () => {
  it("matches prefixes, * wildcards and a final $", () => {
    expect(patternMatches("/blog", "/blog/post")).toBe(true);
    expect(patternMatches("/*.pdf$", "/files/a.pdf")).toBe(true);
    expect(patternMatches("/*.pdf$", "/files/a.pdf?x=1")).toBe(false);
    expect(patternMatches("/a.b", "/axb")).toBe(false);
  });

  it("lets the longest rule win, and allow win a tie (RFC 9309)", () => {
    const rules = [
      { allow: false, path: "/" },
      { allow: true, path: "/blog" },
    ];
    expect(isAllowed(rules, "/pricing")).toBe(false);
    expect(isAllowed(rules, "/blog/post")).toBe(true);
    expect(isAllowed([{ allow: false, path: "/x" }, { allow: true, path: "/x" }], "/x")).toBe(true);
    expect(isAllowed([], "/anything")).toBe(true);
  });
});

describe("checkRobots", () => {
  it("reads the worked example as: training blocked, AI search and people's questions allowed", () => {
    for (const t of ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "Meta-ExternalAgent"]) expect(verdict(EXAMPLE_ROBOTS, t)).toMatchObject({ site: "blocked", page: false, source: "named" });
    for (const t of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "ChatGPT-User"]) expect(verdict(EXAMPLE_ROBOTS, t)).toMatchObject({ site: "partly", page: true, source: "everyone" });
    expect(verdict(EXAMPLE_ROBOTS, "PerplexityBot", "/admin/users").page).toBe(false);
  });

  it("allows everything when there is no robots.txt", () => {
    expect(checkRobots("").every((v) => v.site === "allowed" && v.page && v.source === "none")).toBe(true);
    expect(summarize(checkRobots(""))).toEqual({ allowed: AI_CRAWLER_TOKENS.length, blocked: 0 });
  });

  it("blocks everyone under User-agent: * / Disallow: /", () => {
    expect(summarize(checkRobots("User-agent: *\nDisallow: /\n"))).toEqual({ allowed: 0, blocked: AI_CRAWLER_TOKENS.length });
  });
});

describe("helpers", () => {
  it("turns what people type into a path", () => {
    expect(toPath("")).toBe("/");
    expect(toPath("pricing")).toBe("/pricing");
    expect(toPath("https://example.com/blog/a?x=1#top")).toBe("/blog/a?x=1");
  });

  it("builds a robots.txt address only from a real domain", () => {
    expect(robotsUrl("example.com")).toBe("https://example.com/robots.txt");
    expect(robotsUrl("http://example.com/pricing")).toBe("http://example.com/robots.txt");
    expect(robotsUrl("localhost")).toBeNull();
    expect(robotsUrl("javascript:alert(1)")).toBeNull();
    expect(robotsUrl("")).toBeNull();
  });
});

describe("AI_CRAWLER_TOKENS", () => {
  it("has distinct tokens, each drawn with a bundled logo", () => {
    expect(new Set(AI_CRAWLER_TOKENS.map((c) => c.token.toLowerCase())).size).toBe(AI_CRAWLER_TOKENS.length);
    for (const c of AI_CRAWLER_TOKENS) expect(c.mark in BRAND_ICON_DATA, c.token).toBe(true);
  });

  it("marks the fetchers whose companies say robots.txt may not apply", () => {
    expect(AI_CRAWLER_TOKENS.filter((c) => !c.followsRobots).map((c) => c.token)).toEqual(["ChatGPT-User", "Perplexity-User", "Meta-ExternalFetcher"]);
  });
});
