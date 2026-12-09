import { describe, expect, it, vi } from "vitest";
import { BRAND_ICON_DATA } from "./brand-icons.generated";
import { brandForApp, brandForCompany, brandIcon, type BrandId } from "./brands";
import { faviconSource, fetchFavicon, remoteIconsEnabled } from "./fetch";
import { faviconUrl, rowIcon, siteDomain } from "./resolve";

describe("siteDomain", () => {
  it("reduces a referrer to a bare domain", () => {
    expect(siteDomain("https://www.Google.com/search?q=x")).toBe("google.com");
    expect(siteDomain("news.ycombinator.com")).toBe("news.ycombinator.com");
  });
  it("rejects anything that is not a domain name", () => {
    for (const bad of [
      "",
      "Direct / none",
      "localhost",
      "127.0.0.1",
      "a b.com",
      "evil.com@x",
      "(not set)",
    ])
      expect(siteDomain(bad)).toBeNull();
  });
});

describe("rowIcon", () => {
  const on = { remote: true };
  const off = { remote: false };

  it("gives well-known referrers a bundled logo, whatever their subdomain or country", () => {
    const brand = (id: string) => ({ kind: "brand", id });
    expect(rowIcon("source", "www.google.com", on)).toEqual(brand("google"));
    expect(rowIcon("source", "google.co.uk", on)).toEqual(brand("google"));
    expect(rowIcon("source", "gemini.google.com", on)).toEqual(brand("gemini"));
    expect(rowIcon("source", "news.ycombinator.com", on)).toEqual(brand("hackernews"));
    expect(rowIcon("source", "out.reddit.com", on)).toEqual(brand("reddit"));
    expect(rowIcon("source", "t.co", on)).toEqual(brand("x"));
    expect(rowIcon("source", "l.facebook.com", on)).toEqual(brand("facebook"));
    expect(rowIcon("ai_source", "chatgpt.com", on)).toEqual(brand("chatgpt"));
    expect(rowIcon("ai_source", "claude.ai", on)).toEqual(brand("claude"));
    expect(rowIcon("ai_source", "perplexity.ai", on)).toEqual(brand("perplexity"));
  });
  it("does not mistake look-alike hosts for a brand", () => {
    expect(rowIcon("source", "notgoogle.com", off)).toBeNull();
    expect(rowIcon("source", "google.evil.com", off)).toBeNull();
    expect(rowIcon("source", "myreddit.com", off)).toBeNull();
  });
  it("understands utm_source names", () => {
    expect(rowIcon("utm_source", "twitter", on)).toEqual({ kind: "brand", id: "x" });
    expect(rowIcon("utm_source", "Product Hunt", on)).toEqual({ kind: "brand", id: "producthunt" });
    expect(rowIcon("utm_source", "newsletter", on)).toBeNull();
  });
  it("gives browsers and operating systems a bundled logo", () => {
    for (const [dimension, value, id] of [
      ["browser", "Chrome", "chrome"],
      ["browser", "Safari", "safari"],
      ["browser", "Firefox", "firefox"],
      ["browser", "Edge", "edge"],
      ["browser", "Opera", "opera"],
      ["browser", "Brave", "brave"],
      ["os", "Windows", "windows"],
      ["os", "macOS", "apple"],
      ["os", "iOS", "apple"],
      ["os", "Android", "android"],
      ["os", "Linux", "linux"],
      ["os", "ChromeOS", "chrome"],
    ] as const)
      expect(rowIcon(dimension, value, off)).toEqual({ kind: "brand", id });
  });
  // Every referrer one real site (nexus-ui.com) got on Dec 9, raw and as LogBeam now stores it.
  it.each<[string, BrandId]>([
    ["google.com", "google"],
    ["www.google.co.in", "google"],
    ["bing.com", "bing"],
    ["chatgpt.com", "chatgpt"],
    ["search.brave.com", "brave"],
    ["gemini.google.com", "gemini"],
    ["github.com", "github"],
    ["m.baidu.com", "baidu"],
    ["vercel.com", "vercel"],
    ["com.linkedin.android", "linkedin"],
    ["linkedin.com", "linkedin"],
    ["facebook.com", "facebook"],
    ["instagram.com", "instagram"],
    ["l.meta.ai", "metaai"],
    ["meta.ai", "metaai"],
    ["t.co", "x"],
    ["com.google.android.gm", "gmail"],
    ["org.telegram.messenger", "telegram"],
  ])("shows %s with the %s logo", (host, id) => {
    expect(rowIcon("source", host, on)).toEqual({ kind: "brand", id });
  });

  it("gives devices a glyph", () => {
    expect(rowIcon("device", "desktop", off)).toEqual({ kind: "device", id: "desktop" });
    expect(rowIcon("device", "Mobile", off)).toEqual({ kind: "device", id: "mobile" });
    expect(rowIcon("device", "tablet", off)).toEqual({ kind: "device", id: "tablet" });
    expect(rowIcon("device", "tv", off)).toBeNull();
  });
  it("uses a favicon only for other domains, and only when remote icons are on", () => {
    expect(rowIcon("source", "smallblog.dev", on)).toEqual({ kind: "site", name: "smallblog.dev" });
    expect(rowIcon("source", "smallblog.dev", off)).toBeNull();
    // Sources without a bundled logo get their own site's favicon, under the name they are stored as.
    expect(rowIcon("source", "in.search.yahoo.com", on)).toEqual({ kind: "site", name: "search.yahoo.com" });
    expect(rowIcon("source", "checkout.dodopayments.com", on)).toEqual({ kind: "site", name: "checkout.dodopayments.com" });
    // An Android app LogBeam does not know yet keeps its id.
    expect(rowIcon("source", "com.example.unknownapp", on)).toEqual({ kind: "site", name: "com.example.unknownapp" });
    expect(rowIcon("source", "Direct / none", on)).toBeNull();
  });
  it("has none for pages, countries or unknown browsers", () => {
    expect(rowIcon("page", "/pricing", on)).toBeNull();
    expect(rowIcon("country", "DE", on)).toBeNull();
    expect(rowIcon("browser", "Samsung Internet", on)).toBeNull();
    expect(rowIcon("browser", "Netscape", on)).toBeNull();
  });
  it("serves favicons from this origin", () => {
    expect(faviconUrl("github.com")).toBe("/api/icons/site/github.com");
  });
});

describe("bundled brand data", () => {
  it("has a path for every id the resolver can return", () => {
    for (const id of Object.keys(BRAND_ICON_DATA) as BrandId[]) {
      const icon = brandIcon(id);
      expect(icon.path.length).toBeGreaterThan(20);
      expect(icon.color === null || /^#[0-9a-f]{6}$/.test(icon.color)).toBe(true);
    }
  });
  it("covers the common sources, browsers and operating systems", () => {
    for (const id of ["google", "duckduckgo", "x", "github", "facebook", "linkedin", "reddit", "youtube", "hackernews", "chatgpt", "perplexity", "claude", "gemini", "chrome", "safari", "firefox", "edge", "opera", "brave", "windows", "apple", "android", "linux"])
      expect(Object.keys(BRAND_ICON_DATA)).toContain(id);
  });
});

describe("faviconSource", () => {
  it("only builds URLs for validated domains on a fixed host", () => {
    expect(faviconSource("github.com")).toContain(
      "https://www.google.com/s2/favicons?domain=github.com",
    );
    expect(faviconSource("127.0.0.1")).toBeNull();
    expect(faviconSource("../etc")).toBeNull();
  });
});

describe("fetchFavicon", () => {
  const ok = (type: string, size = 10) =>
    vi.fn(
      async () =>
        new Response(new Uint8Array(size), {
          headers: { "content-type": type },
        }),
    );
  it("returns an image", async () => {
    expect(
      (await fetchFavicon("github.com", ok("image/png")))?.contentType,
    ).toBe("image/png");
  });
  it("returns null for non-images, large bodies, errors and network failures", async () => {
    expect(await fetchFavicon("github.com", ok("text/html"))).toBeNull();
    expect(
      await fetchFavicon("github.com", ok("image/png", 100_000)),
    ).toBeNull();
    expect(
      await fetchFavicon(
        "github.com",
        vi.fn(
          async () =>
            new Response("", {
              status: 404,
              headers: { "content-type": "image/png" },
            }),
        ),
      ),
    ).toBeNull();
    expect(
      await fetchFavicon(
        "github.com",
        vi.fn(async () => Promise.reject(new Error("down"))),
      ),
    ).toBeNull();
  });
  it("does not call out for an invalid name", async () => {
    const f = ok("image/png");
    expect(await fetchFavicon("not a domain", f)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});

describe("remoteIconsEnabled", () => {
  it("is on unless switched off", () => {
    expect(remoteIconsEnabled({})).toBe(true);
    expect(remoteIconsEnabled({ LOGBEAM_REMOTE_ICONS: "off" })).toBe(false);
  });
});

describe("brandForCompany", () => {
  it("finds the logo of every company that runs a known AI crawler, ignoring case", () => {
    expect(brandForCompany("OpenAI")).toBe("chatgpt");
    expect(brandForCompany("Anthropic")).toBe("anthropic");
    expect(brandForCompany(" meta ")).toBe("meta");
    expect(brandForCompany("ByteDance")).toBe("bytedance");
  });

  it("has none for a company whose logo is not bundled", () => {
    expect(brandForCompany("Common Crawl")).toBeNull();
    expect(brandForCompany("")).toBeNull();
  });
});

describe("brandForApp", () => {
  it("knows the AI apps that connect by signing in", () => {
    expect(brandForApp("Claude")).toBe("claude");
    expect(brandForApp("Claude Code")).toBe("claude");
    expect(brandForApp("claude-desktop")).toBe("claude");
    expect(brandForApp("Cursor")).toBe("cursor");
    expect(brandForApp("Codex CLI")).toBe("chatgpt");
    expect(brandForApp("ChatGPT")).toBe("chatgpt");
  });
  it("has none for other names, and does not match inside words", () => {
    expect(brandForApp("My MCP client")).toBeNull();
    expect(brandForApp("Precursory")).toBeNull();
    expect(brandForApp("")).toBeNull();
  });
});
