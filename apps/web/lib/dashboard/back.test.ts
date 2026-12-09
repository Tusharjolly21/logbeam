import { describe, expect, it } from "vitest";
import { backTarget, isBackPage } from "./back";

describe("backTarget", () => {
  it("goes back to the page the link came from, keeping the date range", () => {
    expect(backTarget("s1", { back: "realtime", range: "7d", event_detail: "signup" }, "visitors")).toEqual({ href: "/dashboard/s1/realtime?range=7d", label: "Realtime" });
    expect(backTarget("s1", { back: "overview", from: "2026-12-01", to: "2026-12-08" }, "visitors")).toEqual({ href: "/dashboard/s1?from=2026-12-01&to=2026-12-08", label: "Overview" });
  });
  it("falls back to the list when nothing, or something unknown, is named", () => {
    expect(backTarget("s1", {}, "visitors")).toEqual({ href: "/dashboard/s1/visitors", label: "All visitors" });
    expect(backTarget("s1", { back: "https://evil.example" }, "people")).toEqual({ href: "/dashboard/s1/people", label: "All people" });
    expect(backTarget("s1", { back: "constructor" }, "people").label).toBe("All people");
  });
});

describe("isBackPage", () => {
  it("accepts only the known pages", () => {
    expect(isBackPage("revenue")).toBe(true);
    expect(isBackPage("settings")).toBe(false);
    expect(isBackPage(undefined)).toBe(false);
  });
});
