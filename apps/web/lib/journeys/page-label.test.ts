import { describe, expect, it } from "vitest";
import { pageLabel } from "./page-label";

describe("pageLabel", () => {
  it("names the home page", () => {
    expect(pageLabel("/")).toBe("Home page");
    expect(pageLabel("")).toBe("Home page");
  });

  it("keeps other paths, without a trailing slash", () => {
    expect(pageLabel("/pricing")).toBe("/pricing");
    expect(pageLabel("/docs/")).toBe("/docs");
    expect(pageLabel("/blog/cookieless-analytics")).toBe("/blog/cookieless-analytics");
  });
});
