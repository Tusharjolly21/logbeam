import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SiteHealthNotice } from "@/lib/site-health/notice";
import { DismissibleSiteHealthNotice } from "./site-health-dismiss";

const notice: SiteHealthNotice = {
  tone: "warning",
  key: "refused:origin_not_allowed:https://shop.example.com",
  title: "Visits from https://shop.example.com are being turned away",
  body: "Not in allowed origins.",
  fix: "Add it in site settings.",
  action: { label: "Open site settings", href: "/dashboard/s1/settings" },
};

describe("DismissibleSiteHealthNotice", () => {
  it("shows the notice with its action and a close button", () => {
    const html = renderToStaticMarkup(createElement(DismissibleSiteHealthNotice, { siteId: "s1", notice }));
    expect(html).toContain("Visits from https://shop.example.com are being turned away");
    expect(html).toContain('href="/dashboard/s1/settings"');
    expect(html).toContain('aria-label="Close this notice"');
  });
});
