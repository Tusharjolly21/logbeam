import { describe, expect, it } from "vitest";
import { showsLiveBadge } from "./live-badge";

describe("online pill placement", () => {
  it("shows on a site's report pages", () => {
    expect(showsLiveBadge("/dashboard/s1", "s1")).toBe(true);
    expect(showsLiveBadge("/dashboard/s1/goals", "s1")).toBe(true);
    expect(showsLiveBadge("/dashboard/s1/goals/g1", "s1")).toBe(true);
  });

  it("stays off pages that already show it or are not about traffic", () => {
    expect(showsLiveBadge("/dashboard/s1/realtime", "s1")).toBe(false);
    expect(showsLiveBadge("/dashboard/s1/settings", "s1")).toBe(false);
    expect(showsLiveBadge("/dashboard/s1/settings/alerts", "s1")).toBe(false);
    expect(showsLiveBadge("/dashboard/s1/install", "s1")).toBe(false);
  });

  it("never shows for another site or outside a site", () => {
    expect(showsLiveBadge("/dashboard/s2/goals", "s1")).toBe(false);
    expect(showsLiveBadge("/dashboard/s10", "s1")).toBe(false);
    expect(showsLiveBadge("/settings/members", "s1")).toBe(false);
  });
});
