import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard/s1/settings/revenue" }));

const { SettingsMenu } = await import("./settings-menu");

describe("settings menu", () => {
  const html = renderToStaticMarkup(createElement(SettingsMenu, { siteId: "s1" }));
  const rail = html.slice(html.indexOf('class="settings-rail"'));

  it("renders the wide-screen list and the phone rail", () => {
    expect(html).toContain('class="settings-menu"');
    expect(html).toContain('class="settings-rail"');
  });

  it("gives every page a tile in the rail, named in full for screen readers and in one word on screen", () => {
    expect(rail.match(/class="rail-item"/g)).toHaveLength(11);
    expect(rail).toContain('aria-label="AI crawlers"');
    expect(rail).toContain(">Crawlers</span>");
    expect(rail).toContain('href="/dashboard/s1/settings/crawlers"');
  });

  it("rings only the current page", () => {
    expect(rail.match(/aria-current="page"/g)).toHaveLength(1);
    expect(rail).toMatch(/<a[^>]*href="\/dashboard\/s1\/settings\/revenue"[^>]*aria-current="page"|<a[^>]*aria-current="page"[^>]*href="\/dashboard\/s1\/settings\/revenue"/);
    expect(rail.match(/class="rail-ring"/g)).toHaveLength(1);
  });
});
