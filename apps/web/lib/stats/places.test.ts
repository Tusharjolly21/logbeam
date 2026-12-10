import { describe, expect, it } from "vitest";
import { dimensionLabel } from "../dashboard/labels";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "./memory";
import { demoPlace } from "./demo";
import { cityKey, parsePlace, placeName, regionKey } from "./places";

describe("place keys", () => {
  it("keeps each place with its country, so namesakes stay apart", () => {
    expect(regionKey("IN", "Punjab")).not.toBe(regionKey("PK", "Punjab"));
    expect(cityKey("US", "Illinois", "Springfield")).not.toBe(cityKey("US", "Missouri", "Springfield"));
  });

  it("is empty when the place is unknown", () => {
    expect(regionKey("IN", "")).toBe("");
    expect(regionKey("", "Maharashtra")).toBe("");
    expect(cityKey("IN", "Maharashtra", "")).toBe("");
    expect(cityKey("", "", "Mumbai")).toBe("");
  });

  it("reads keys back, including a city whose region is unknown", () => {
    expect(parsePlace(regionKey("IN", "Maharashtra"))).toEqual({ country: "IN", region: "Maharashtra", city: "" });
    expect(parsePlace(cityKey("IN", "Maharashtra", "Mumbai"))).toEqual({ country: "IN", region: "Maharashtra", city: "Mumbai" });
    expect(parsePlace(cityKey("SG", "", "Singapore"))).toEqual({ country: "SG", region: "", city: "Singapore" });
    for (const bad of ["", "Mumbai", "IN|", "|Mumbai", "a|b|c|d"]) expect(parsePlace(bad)).toBeNull();
    expect(placeName("IN|Maharashtra|Mumbai")).toBe("Mumbai");
    expect(placeName("IN|Maharashtra")).toBe("Maharashtra");
  });

  it("shows the place's own name after its country's flag", () => {
    expect(dimensionLabel("city", "IN|Maharashtra|Mumbai")).toBe("🇮🇳 Mumbai");
    expect(dimensionLabel("region", "US|California")).toBe("🇺🇸 California");
    expect(dimensionLabel("city", "")).toBeNull();
  });
});

describe("Regions and Cities reports", () => {
  const ev = (n: number, visitor: string, country: string, region?: string, city?: string): StoredEvent => ({
    event_id: `e${n}`, site_id: "s1", ts: "2026-12-08T10:00:00.000Z", type: "pageview", name: "page_view", host: "a.com", path: "/",
    referrer: "", utm: {}, country, region, city, device: "desktop", browser: "Chrome", os: "macOS", visitor_id: visitor, props: "{}",
  });
  const stats = new MemoryStats([
    ev(1, "a", "IN", "Maharashtra", "Mumbai"),
    ev(2, "b", "IN", "Maharashtra", "Pune"),
    ev(3, "c", "PK", "Punjab", "Lahore"),
    ev(4, "d", "IN", "Punjab", "Ludhiana"),
    // Written before places were recorded.
    ev(5, "e", "DE"),
  ]);
  const range = resolveRange({ range: "custom", from: "2026-12-08", to: "2026-12-08" }, new Date("2026-12-10T00:00:00Z"));

  it("counts visitors per region and per city, and the unknown ones under \"\"", async () => {
    const regions = await stats.breakdown("s1", range, "region", 10);
    expect(Object.fromEntries(regions.map((r) => [r.key, r.visitors]))).toEqual({ "IN|Maharashtra": 2, "PK|Punjab": 1, "IN|Punjab": 1, "": 1 });
    const cities = await stats.breakdown("s1", range, "city", 10);
    expect(cities.map((r) => r.key)).toContain("IN|Maharashtra|Mumbai");
  });

  it("filters by a region", async () => {
    const s = await stats.summary("s1", range, [{ dimension: "region", value: "IN|Maharashtra" }]);
    expect(s.visitors).toBe(2);
  });
});

describe("sample places", () => {
  it("are stable per visitor and belong to the visitor's country", () => {
    expect(demoPlace("IN", "v1-2")).toEqual(demoPlace("IN", "v1-2"));
    const cities = new Set(Array.from({ length: 400 }, (_, i) => demoPlace("IN", `v${i}`).city));
    expect(cities.has("Mumbai")).toBe(true);
    expect(cities.has("London")).toBe(false);
    expect(demoPlace("", "v1")).toEqual({ region: "", city: "" });
  });
});
