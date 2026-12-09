import { describe, expect, it } from "vitest";
import { ANDROID_APPS, canonicalReferrerHost, sameSiteHost } from "./referrers";

describe("canonicalReferrerHost", () => {
  // The referrer hosts a real site (nexus-ui.com) reported on Dec 9, as browsers send them.
  it.each([
    ["www.google.com", "google.com"],
    ["google.co.in", "google.com"],
    ["www.google.de", "google.com"],
    ["www.bing.com", "bing.com"],
    ["cn.bing.com", "bing.com"],
    ["chatgpt.com", "chatgpt.com"],
    ["chat.openai.com", "chatgpt.com"],
    ["search.brave.com", "search.brave.com"],
    ["gemini.google.com", "gemini.google.com"],
    ["github.com", "github.com"],
    ["m.baidu.com", "baidu.com"],
    ["www.baidu.com", "baidu.com"],
    ["vercel.com", "vercel.com"],
    ["checkout.dodopayments.com", "checkout.dodopayments.com"],
    ["com.linkedin.android", "linkedin.com"],
    ["www.linkedin.com", "linkedin.com"],
    ["lnkd.in", "linkedin.com"],
    ["facebook.com", "facebook.com"],
    ["l.facebook.com", "facebook.com"],
    ["lm.facebook.com", "facebook.com"],
    ["m.facebook.com", "facebook.com"],
    ["in.search.yahoo.com", "search.yahoo.com"],
    ["r.search.yahoo.com", "search.yahoo.com"],
    ["instagram.com", "instagram.com"],
    ["l.instagram.com", "instagram.com"],
    ["l.meta.ai", "meta.ai"],
    ["t.co", "x.com"],
    ["twitter.com", "x.com"],
    ["mobile.twitter.com", "x.com"],
  ])("%s -> %s", (raw, want) => expect(canonicalReferrerHost(raw)).toBe(want));

  it("maps Android app ids to the site of the same product", () => {
    expect(canonicalReferrerHost("com.google.android.gm")).toBe("mail.google.com");
    expect(canonicalReferrerHost("com.google.android.googlequicksearchbox")).toBe("google.com");
    expect(canonicalReferrerHost("org.telegram.messenger")).toBe("t.me");
    expect(canonicalReferrerHost("com.reddit.frontpage")).toBe("reddit.com");
  });

  it("maps every Android app to a host that is already canonical", () => {
    for (const [app, host] of Object.entries(ANDROID_APPS)) expect(canonicalReferrerHost(host), app).toBe(host);
  });

  it("keeps unknown sources as they are, only cleaned", () => {
    expect(canonicalReferrerHost("news.example.org")).toBe("news.example.org");
    expect(canonicalReferrerHost(" WWW.Example.COM. ")).toBe("example.com");
    expect(canonicalReferrerHost("com.unknown.app")).toBe("com.unknown.app");
    expect(canonicalReferrerHost("")).toBe("");
  });

  it("keeps hosts whose subdomains are different sites apart", () => {
    expect(canonicalReferrerHost("someone.github.io")).toBe("someone.github.io");
    expect(canonicalReferrerHost("letters.substack.com")).toBe("letters.substack.com");
    expect(canonicalReferrerHost("news.google.com")).toBe("news.google.com");
    expect(canonicalReferrerHost("mail.google.com")).toBe("mail.google.com");
  });

  it("never strips a prefix down to a bare top-level domain", () => {
    expect(canonicalReferrerHost("m.me")).toBe("m.me");
    expect(canonicalReferrerHost("l.co")).toBe("l.co");
  });

  it("is stable: applying it twice changes nothing", () => {
    for (const h of ["www.google.co.uk", "m.baidu.com", "com.linkedin.android", "lm.facebook.com", "t.co", "acme.slack.com"])
      expect(canonicalReferrerHost(canonicalReferrerHost(h))).toBe(canonicalReferrerHost(h));
  });
});

describe("sameSiteHost", () => {
  it("ignores www. and case", () => {
    expect(sameSiteHost("www.nexus-ui.com", "nexus-ui.com")).toBe(true);
    expect(sameSiteHost("Nexus-UI.com", "www.nexus-ui.com")).toBe(true);
    expect(sameSiteHost("docs.nexus-ui.com", "nexus-ui.com")).toBe(false);
  });
});
