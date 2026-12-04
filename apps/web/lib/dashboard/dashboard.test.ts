import { describe, expect, it } from "vitest";
import { firstValues, hrefWith } from "./href";
import { countryFlag, countryName, dimensionLabel } from "./labels";
import { PANELS, selectTabs } from "./panels";

describe("selectTabs", () => {
  it("defaults every panel to its first tab", () => {
    expect(selectTabs({}).map((s) => s.tab.dimension)).toEqual(["page", "source", "device", "country"]);
  });

  it("reads the selected tab from the panel's param and ignores unknown or foreign values", () => {
    const sel = selectTabs({ sources: "utm_campaign", devices: "country", countries: "nope" });
    expect(sel.map((s) => s.tab.dimension)).toEqual(["page", "utm_campaign", "device", "country"]);
  });

  it("covers every dimension exactly once", () => {
    const dims = PANELS.flatMap((p) => p.tabs.map((t) => t.dimension));
    expect(new Set(dims).size).toBe(dims.length);
    expect(dims.sort()).toEqual(["browser", "country", "device", "os", "page", "source", "utm_campaign", "utm_medium", "utm_source"]);
  });
});

describe("labels", () => {
  it("turns country codes into flags and names", () => {
    expect(countryFlag("DE")).toBe("🇩🇪");
    expect(countryFlag("de")).toBe("");
    expect(countryName("US")).toBe("United States");
    expect(dimensionLabel("country", "GB")).toBe("🇬🇧 United Kingdom");
    expect(dimensionLabel("country", "T1")).toBe("T1");
  });

  it("capitalizes devices, keeps other values and returns null for empty", () => {
    expect(dimensionLabel("device", "mobile")).toBe("Mobile");
    expect(dimensionLabel("browser", "Samsung Internet")).toBe("Samsung Internet");
    expect(dimensionLabel("source", "")).toBeNull();
  });
});

describe("hrefWith", () => {
  it("keeps current params, applies the patch and sorts keys", () => {
    expect(hrefWith("/dashboard", { range: "30d", sources: "utm_source" }, { devices: "os" })).toBe(
      "/dashboard?devices=os&range=30d&sources=utm_source",
    );
  });

  it("removes params patched to null and encodes values", () => {
    expect(hrefWith("/dashboard", { range: "7d", event: "a b" }, { range: null })).toBe("/dashboard?event=a+b");
    expect(hrefWith("/dashboard", {}, {})).toBe("/dashboard");
  });

  it("takes the first value of array params", () => {
    expect(firstValues({ a: ["1", "2"], b: "3", c: undefined })).toEqual({ a: "1", b: "3", c: undefined });
  });
});
