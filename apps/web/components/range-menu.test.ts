import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { resolveRange } from "@/lib/range";
import { RangeMenu } from "./range-menu";

const now = new Date("2026-12-09T10:00:00Z");

describe("RangeMenu", () => {
  const html = renderToStaticMarkup(createElement(RangeMenu, { range: resolveRange({ range: "30d" }, now), basePath: "/dashboard/s1", params: { range: "30d", event: "signup" } }));

  it("names the range on its button", () => {
    expect(html).toMatch(/<summary[\s\S]*Last 30 days[\s\S]*<\/summary>/);
  });

  it("links every preset, keeping other parameters, and marks the current one", () => {
    expect(html).toContain(`href="/dashboard/s1?event=signup&amp;range=7d"`);
    expect(html).toMatch(/aria-current="true"[^>]*>[^<]*<span[^>]*>Last 30 days/);
  });

  it("hints each preset's key, except on the current one", () => {
    expect(html).toContain('aria-label="or press W"');
    expect(html).not.toContain('aria-label="or press T"');
  });

  it("offers a custom range calendar, not the browser's ambiguous date fields, keeping other parameters", () => {
    expect(html).toContain('name="from"');
    expect(html).toContain('name="to"');
    expect(html).not.toContain('type="date"');
    expect(html).toContain('role="grid"');
    expect(html).toContain('<input type="hidden" name="event" value="signup"/>');
  });
});
