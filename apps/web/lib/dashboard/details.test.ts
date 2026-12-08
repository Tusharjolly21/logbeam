import { describe, expect, it } from "vitest";
import { DETAILS_PARAM, parseDetails, searchRows, withShares } from "./details";

describe("parseDetails", () => {
  it("finds the panel and tab a dimension belongs to", () => {
    expect(parseDetails({ [DETAILS_PARAM]: "utm_campaign" })).toMatchObject({ panel: { id: "sources" }, tab: { dimension: "utm_campaign", label: "Campaign" } });
    expect(parseDetails({ [DETAILS_PARAM]: "page" })).toMatchObject({ panel: { id: "pages" }, tab: { dimension: "page" } });
    expect(parseDetails({ [DETAILS_PARAM]: "country" })).toMatchObject({ panel: { id: "countries" } });
  });
  it("is null without the param or for something that is not a report tab", () => {
    expect(parseDetails({})).toBeNull();
    expect(parseDetails({ [DETAILS_PARAM]: "" })).toBeNull();
    expect(parseDetails({ [DETAILS_PARAM]: "password" })).toBeNull();
    expect(parseDetails({ [DETAILS_PARAM]: "__proto__" })).toBeNull();
  });
});

describe("withShares", () => {
  it("adds each row's share of all visitors, to one decimal", () => {
    const rows = withShares(
      [
        { key: "/", visitors: 200, pageviews: 300 },
        { key: "/a", visitors: 1, pageviews: 1 },
      ],
      300,
    );
    expect(rows.map((r) => r.percent)).toEqual([66.7, 0.3]);
    expect(rows[0]).toMatchObject({ key: "/", visitors: 200, pageviews: 300 });
  });
  it("is 0 for every row when there were no visitors", () => {
    expect(withShares([{ key: "x", visitors: 0, pageviews: 0 }], 0)[0]!.percent).toBe(0);
  });
});

describe("searchRows", () => {
  const rows = [{ key: "www.google.com" }, { key: "" }, { key: "news.ycombinator.com" }, { key: "DE" }];
  const display = (key: string) => (key === "" ? "Direct / none" : key === "DE" ? "Germany" : key);

  it("keeps every row, in order, for an empty query", () => {
    expect(searchRows(rows, "  ", display)).toEqual(rows);
  });
  it("matches the display text or the stored value, ignoring case", () => {
    expect(searchRows(rows, "GOOGLE", display).map((r) => r.key)).toEqual(["www.google.com"]);
    expect(searchRows(rows, "direct", display).map((r) => r.key)).toEqual([""]);
    expect(searchRows(rows, "germ", display).map((r) => r.key)).toEqual(["DE"]);
    expect(searchRows(rows, "de", display).map((r) => r.key)).toEqual(["DE"]);
  });
  it("needs every word", () => {
    expect(searchRows(rows, "news com", display).map((r) => r.key)).toEqual(["news.ycombinator.com"]);
    expect(searchRows(rows, "news org", display)).toEqual([]);
  });
});
