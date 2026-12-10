import { describe, expect, it } from "vitest";
import { isStatsCard, parseShareOptions, SHARE_CARDS, shareFileName, shareImageHref } from "./options";

describe("parseShareOptions", () => {
  it("needs a card it knows", () => {
    expect(parseShareOptions({})).toBeNull();
    expect(parseShareOptions({ card: "nope" })).toBeNull();
  });

  it("defaults to the card's first tab, the wide size and numbers shown", () => {
    expect(parseShareOptions({ card: "countries" })).toEqual({ card: "countries", dimension: "country", size: "wide", hideNumbers: false });
  });

  it("keeps a tab of the card, and ignores a tab of another card", () => {
    expect(parseShareOptions({ card: "countries", tab: "city" })?.dimension).toBe("city");
    expect(parseShareOptions({ card: "countries", tab: "browser" })?.dimension).toBe("country");
  });

  it("gives the overview chart and the report pages no tab", () => {
    for (const card of ["overview", "realtime", "revenue"]) expect(parseShareOptions({ card, tab: "city" })?.dimension).toBeNull();
  });

  it("reads tall and hidden numbers, and nothing else as either", () => {
    expect(parseShareOptions({ card: "sources", size: "tall", hide: "1" })).toMatchObject({ size: "tall", hideNumbers: true });
    expect(parseShareOptions({ card: "sources", size: "huge", hide: "yes" })).toMatchObject({ size: "wide", hideNumbers: false });
  });
});

describe("shareImageHref", () => {
  it("carries the card, its options and the page's range, never its filters", () => {
    const href = shareImageHref("site 1", { card: "countries", dimension: "city", size: "tall", hideNumbers: true }, { range: "custom", from: "2026-12-01", to: "2026-12-05", country: "US", details: "page" });
    const url = new URL(href, "https://logbeam.io");
    expect(url.pathname).toBe("/api/sites/site%201/share-image");
    expect(Object.fromEntries(url.searchParams)).toEqual({ card: "countries", tab: "city", size: "tall", hide: "1", range: "custom", from: "2026-12-01", to: "2026-12-05" });
  });

  it("leaves the defaults out", () => {
    expect(shareImageHref("s", { card: "overview", dimension: null, size: "wide", hideNumbers: false }, {})).toBe("/api/sites/s/share-image?card=overview");
  });

  it("round-trips through parseShareOptions", () => {
    const options = { card: "devices", dimension: "browser", size: "tall", hideNumbers: true } as const;
    const url = new URL(shareImageHref("s", options, {}), "https://logbeam.io");
    expect(parseShareOptions(Object.fromEntries(url.searchParams))).toEqual(options);
  });
});

describe("shareFileName", () => {
  it("is a tidy slug of the site, card and range", () => {
    expect(shareFileName("nexus-ui.com", "Locations", "Last 30 days")).toBe("nexus-ui-com-locations-last-30-days.png");
    expect(shareFileName("a.io", "Sources", "Dec 1 – Dec 5")).toBe("a-io-sources-dec-1-dec-5.png");
  });
});

describe("isStatsCard", () => {
  it("tells the dashboard's cards from the report pages", () => {
    expect(SHARE_CARDS.filter(isStatsCard)).toEqual(["overview", "pages", "sources", "devices", "countries"]);
  });
});
