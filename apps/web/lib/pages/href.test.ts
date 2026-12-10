import { describe, expect, it } from "vitest";
import { MAX_PAGE_PATH, pageReportHref, parsePagePath } from "./href";

describe("page report links", () => {
  it("keeps only the date range, and names where to go back to", () => {
    expect(pageReportHref("s1", "/pricing", { range: "7d", f_country: "IN", details: "page" }, "overview")).toBe("/dashboard/s1/pages?back=overview&path=%2Fpricing&range=7d");
    expect(pageReportHref("s1", "/", { from: "2026-12-01", to: "2026-12-08" })).toBe("/dashboard/s1/pages?from=2026-12-01&path=%2F&to=2026-12-08");
  });

  it("accepts only paths a page view could have", () => {
    expect(parsePagePath({ path: "/blog/a?b=1" })).toBe("/blog/a?b=1");
    expect(parsePagePath({})).toBeNull();
    expect(parsePagePath({ path: "" })).toBeNull();
    expect(parsePagePath({ path: "https://evil.example/" })).toBeNull();
    expect(parsePagePath({ path: `/${"a".repeat(MAX_PAGE_PATH)}` })).toBeNull();
  });
});
