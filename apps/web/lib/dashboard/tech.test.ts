import { describe, expect, it } from "vitest";
import { techParts } from "./tech";

describe("techParts", () => {
  it("lists browser, OS and device in that order, with display labels", () => {
    expect(techParts({ browser: "Chrome", os: "macOS", device: "desktop" })).toEqual([
      { dimension: "browser", value: "Chrome", label: "Chrome" },
      { dimension: "os", value: "macOS", label: "macOS" },
      { dimension: "device", value: "desktop", label: "Desktop" },
    ]);
  });

  it("leaves out the parts that are unknown", () => {
    expect(techParts({ browser: "", os: "iOS", device: "" })).toEqual([{ dimension: "os", value: "iOS", label: "iOS" }]);
    expect(techParts({ browser: "", os: "", device: "" })).toEqual([]);
  });
});
