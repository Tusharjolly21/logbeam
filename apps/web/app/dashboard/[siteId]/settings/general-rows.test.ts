import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../sites/actions", () => ({ updateSite: vi.fn(), deleteSite: vi.fn() }));

const { DeleteSiteRow, SiteSettingsForm } = await import("./settings-forms");

const site = { id: "s1", name: "NexusUI", mode: "private", allowedOrigins: "https://nexus-ui.com\nhttps://www.nexus-ui.com", timezone: "UTC" };
const form = (over: Partial<typeof site> = {}) => renderToStaticMarkup(createElement(SiteSettingsForm, { site: { ...site, ...over } }));

describe("SiteSettingsForm", () => {
  it("is one Site group of rows with a single save", () => {
    const html = form();
    for (const title of ["Name", "Tracking mode", "Time zone", "Allowed websites"]) expect(html).toContain(`>${title}<`);
    expect(html.match(/type="submit"/g)).toHaveLength(1);
    expect(html).toContain("Save changes");
  });

  it("keeps the origins posting while their editor is folded away", () => {
    const html = form();
    expect(html).toMatch(/type="hidden" name="allowedOrigins" value="https:\/\/nexus-ui.com\nhttps:\/\/www.nexus-ui.com"/);
    expect(html).not.toContain("<textarea");
    expect(html).toContain("nexus-ui.com and www.nexus-ui.com can send visits");
  });

  it("says what the saved mode does", () => {
    expect(form({ mode: "private" })).toContain("without cookies");
    expect(form({ mode: "product" })).toContain("random id");
  });

  it("names each mode in plain words in the picker", () => {
    const html = form();
    expect(html).toContain("Private · visits only");
  });

  it("names the saved zone in the time zone row", () => {
    expect(form({ timezone: "UTC" })).toContain("UTC. Days, charts and reports start at midnight here");
  });
});

describe("DeleteSiteRow", () => {
  it("is a quiet red button that asks first", () => {
    const html = renderToStaticMarkup(createElement(DeleteSiteRow, { siteId: "s1", domain: "nexus-ui.com" }));
    expect(html).toContain("Delete this website");
    expect(html).toContain("nexus-ui.com for good");
    expect(html).toContain("btn-danger");
    expect(html).toContain("Delete…");
  });
});
