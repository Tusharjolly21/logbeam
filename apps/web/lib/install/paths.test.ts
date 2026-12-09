import { describe, expect, it } from "vitest";
import { installPath, setupEverythingPath } from "./paths";

describe("installPath", () => {
  it("is the site's setup page", () => {
    expect(installPath("e82aa04c-0066")).toBe("/dashboard/e82aa04c-0066/install");
  });
  it("escapes an odd id instead of breaking out of the path", () => {
    expect(installPath("a/b?c")).toBe("/dashboard/a%2Fb%3Fc/install");
  });
});

describe("setupEverythingPath", () => {
  it("opens Install settings with the feature picked, at the picker", () => {
    expect(setupEverythingPath("s1", "revenue")).toBe("/dashboard/s1/settings/install?with=revenue#setup-everything");
  });
});
