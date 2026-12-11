import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isSettingsActive, railLabel, settingsHref, SITE_SETTINGS_NAV } from "./settings-nav";

const items = SITE_SETTINGS_NAV.flatMap((g) => g.items);
const settingsDir = join(__dirname, "../../app/dashboard/[siteId]/settings");

describe("site settings menu", () => {
  it("links every entry to a page that exists", () => {
    for (const item of items) expect(existsSync(join(settingsDir, item.path, "page.tsx")), item.label).toBe(true);
  });

  it("lists every settings page once", () => {
    const paths = items.map((i) => i.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toEqual(["", "install", "revenue", "crawlers", "search-console", "import", "exclusions", "alerts", "privacy", "sharing", "warehouse"]);
  });

  it("builds hrefs under the site's settings", () => {
    expect(settingsHref("s1", "")).toBe("/dashboard/s1/settings");
    expect(settingsHref("s1", "revenue")).toBe("/dashboard/s1/settings/revenue");
  });

  it("lights General only on its own page", () => {
    expect(isSettingsActive("/dashboard/s1/settings", "s1", "")).toBe(true);
    expect(isSettingsActive("/dashboard/s1/settings/", "s1", "")).toBe(true);
    expect(isSettingsActive("/dashboard/s1/settings/alerts", "s1", "")).toBe(false);
  });

  it("lights a page and its sub-pages, never a look-alike", () => {
    expect(isSettingsActive("/dashboard/s1/settings/alerts", "s1", "alerts")).toBe(true);
    expect(isSettingsActive("/dashboard/s1/settings/import/job-1", "s1", "import")).toBe(true);
    expect(isSettingsActive("/dashboard/s1/settings/imports", "s1", "import")).toBe(false);
    expect(isSettingsActive("/dashboard/s2/settings/alerts", "s1", "alerts")).toBe(false);
  });

  it("names every page in the phone rail with one short word", () => {
    const words = items.map(railLabel);
    expect(new Set(words).size).toBe(words.length);
    for (const w of words) {
      expect(w, w).not.toMatch(/\s/);
      expect(w.length, w).toBeLessThanOrEqual(9);
    }
    expect(railLabel(items.find((i) => i.path === "crawlers")!)).toBe("Crawlers");
    expect(railLabel(items[0]!)).toBe("General");
  });
});
