import { describe, expect, it } from "vitest";
import { currentSection, isSectionActive, keptQuery, SITE_NAV, SITE_SECTIONS, sectionHref } from "./nav";

const params = (q: string) => new URLSearchParams(q);

describe("site navigation", () => {
  it("lists every page once, with its own icon", () => {
    const paths = SITE_SECTIONS.map((s) => s.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(new Set(SITE_SECTIONS.map((s) => s.icon)).size).toBe(SITE_SECTIONS.length);
  });

  it("starts with the unlabelled group holding the Overview", () => {
    expect(SITE_NAV[0]?.label).toBeNull();
    expect(SITE_NAV[0]?.items[0]).toMatchObject({ path: "", label: "Overview" });
    expect(SITE_NAV.slice(1).every((g) => g.label)).toBe(true);
  });

  it("builds links under the site", () => {
    expect(sectionHref("s1", "")).toBe("/dashboard/s1");
    expect(sectionHref("s1", "goals")).toBe("/dashboard/s1/goals");
  });

  it("lights the Overview only on the site root", () => {
    expect(isSectionActive("/dashboard/s1", "s1", "")).toBe(true);
    expect(isSectionActive("/dashboard/s1/goals", "s1", "")).toBe(false);
  });

  it("keeps a page lit on its sub-pages but not on look-alike names", () => {
    expect(isSectionActive("/dashboard/s1/goals/g9", "s1", "goals")).toBe(true);
    expect(isSectionActive("/dashboard/s1/goalsx", "s1", "goals")).toBe(false);
    expect(isSectionActive("/dashboard/s2/goals", "s1", "goals")).toBe(false);
  });

  it("names the current page", () => {
    expect(currentSection("/dashboard/s1/people/p1", "s1").label).toBe("People");
    expect(currentSection("/dashboard/s1", "s1").label).toBe("Overview");
    expect(currentSection("/dashboard/s1/settings/alerts", "s1").label).toBe("Settings");
    expect(currentSection("/dashboard/s1/search", "s1").label).toBe("Google search");
  });

  it("carries only the date range from page to page", () => {
    expect(keptQuery(params("range=30d&event=signup"))).toBe("?range=30d");
    expect(keptQuery(params("range=custom&from=2026-12-01&to=2026-12-05"))).toBe("?range=custom&from=2026-12-01&to=2026-12-05");
    expect(keptQuery(params("filter=x"))).toBe("");
  });
});

describe("workspace navigation", async () => {
  const { WORKSPACE_NAV, isWorkspaceLinkActive } = await import("./workspace-nav");
  it("lists each page once", () => {
    const hrefs = WORKSPACE_NAV.flatMap((g) => g.items.map((i) => i.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
  it("lights All websites only on its own page", () => {
    expect(isWorkspaceLinkActive("/dashboard", "/dashboard")).toBe(true);
    expect(isWorkspaceLinkActive("/dashboard/s1", "/dashboard")).toBe(false);
    expect(isWorkspaceLinkActive("/settings/members", "/settings/members")).toBe(true);
    expect(isWorkspaceLinkActive("/settings/membersx", "/settings/members")).toBe(false);
  });
});
