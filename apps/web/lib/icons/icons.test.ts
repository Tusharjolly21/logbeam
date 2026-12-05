import { describe, expect, it, vi } from "vitest";
import { fetchIcon, iconSource, remoteIconsEnabled } from "./fetch";
import { brandSlug, iconTarget, iconUrl, siteDomain } from "./resolve";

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

describe("iconTarget", () => {
  it("gives sources a site icon and browsers a brand logo", () => {
    expect(iconTarget("source", "www.google.com")).toEqual({
      kind: "site",
      name: "google.com",
    });
    expect(iconTarget("browser", "Chrome")).toEqual({
      kind: "brand",
      name: "googlechrome",
    });
    expect(iconTarget("os", "macOS")).toEqual({ kind: "brand", name: "apple" });
  });
  it("has none for pages, countries or unknown browsers", () => {
    expect(iconTarget("page", "/pricing")).toBeNull();
    expect(iconTarget("country", "DE")).toBeNull();
    expect(brandSlug("Netscape")).toBeNull();
  });
  it("serves icons from this origin", () => {
    expect(iconUrl({ kind: "site", name: "github.com" })).toBe(
      "/api/icons/site/github.com",
    );
  });
});

describe("iconSource", () => {
  it("only builds URLs for validated names on fixed hosts", () => {
    expect(iconSource("site", "github.com")).toContain(
      "https://www.google.com/s2/favicons?domain=github.com",
    );
    expect(iconSource("brand", "googlechrome")).toBe(
      "https://cdn.simpleicons.org/googlechrome",
    );
    expect(iconSource("site", "127.0.0.1")).toBeNull();
    expect(iconSource("brand", "../etc")).toBeNull();
    expect(iconSource("other", "x")).toBeNull();
  });
});

describe("fetchIcon", () => {
  const ok = (type: string, size = 10) =>
    vi.fn(
      async () =>
        new Response(new Uint8Array(size), {
          headers: { "content-type": type },
        }),
    );
  it("returns an image", async () => {
    expect(
      (await fetchIcon("site", "github.com", ok("image/png")))?.contentType,
    ).toBe("image/png");
  });
  it("returns null for non-images, large bodies, errors and network failures", async () => {
    expect(await fetchIcon("site", "github.com", ok("text/html"))).toBeNull();
    expect(
      await fetchIcon("site", "github.com", ok("image/png", 100_000)),
    ).toBeNull();
    expect(
      await fetchIcon(
        "site",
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
      await fetchIcon(
        "site",
        "github.com",
        vi.fn(async () => Promise.reject(new Error("down"))),
      ),
    ).toBeNull();
  });
  it("does not call out for an invalid name", async () => {
    const f = ok("image/png");
    expect(await fetchIcon("site", "not a domain", f)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});

describe("remoteIconsEnabled", () => {
  it("is on unless switched off", () => {
    expect(remoteIconsEnabled({})).toBe(true);
    expect(remoteIconsEnabled({ LOGBEAM_REMOTE_ICONS: "off" })).toBe(false);
  });
});
