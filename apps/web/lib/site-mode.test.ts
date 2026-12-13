import { describe, expect, it } from "vitest";
import { MODE_INFO, modeInfo, modeLabel, siteMode } from "./site-mode";

describe("site modes in plain words", () => {
  it("names both modes by what they get you", () => {
    expect(MODE_INFO.private.plain).toBe("Visits only");
    expect(MODE_INFO.product.plain).toBe("Visits and people");
  });
  it("says what each one costs: nothing stored, or one id that may need consent", () => {
    expect(MODE_INFO.private.summary).toContain("without cookies");
    expect(MODE_INFO.product.caveat).toContain("consent");
    expect(MODE_INFO.private.caveat).toContain("sale");
  });
  it("treats anything unknown as Private, the safe default", () => {
    expect(siteMode("product")).toBe("product");
    expect(siteMode("")).toBe("private");
    expect(modeInfo("weird").mode).toBe("private");
  });
  it("labels a mode for the line next to the key", () => {
    expect(modeLabel("product")).toBe("Product mode · visits and people");
    expect(modeLabel("private")).toBe("Private mode · visits only");
  });
});
