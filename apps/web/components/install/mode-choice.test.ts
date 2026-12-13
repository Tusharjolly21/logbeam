import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MODE_INFO } from "@/lib/site-mode";

vi.mock("@/app/dashboard/[siteId]/setup-actions", () => ({ setSiteMode: async () => ({ ok: true }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
const { ModeCards, ModeRow } = await import("./mode-choice");

describe("ModeCards", () => {
  it("offers both modes as radios named mode, with the default picked", () => {
    const html = renderToStaticMarkup(createElement(ModeCards, { defaultMode: "private" }));
    const radios = html.match(/<input[^>]*>/g) ?? [];
    expect(radios).toHaveLength(2);
    for (const r of radios) expect(r).toMatch(/type="radio"[^>]*name="mode"/);
    expect(radios.find((r) => r.includes('value="private"'))).toContain('checked=""');
    expect(radios.find((r) => r.includes('value="product"'))).not.toContain('checked=""');
  });
  it("defines each mode where it is chosen: what you see and what it asks", () => {
    const html = renderToStaticMarkup(createElement(ModeCards, { defaultMode: "product" }));
    for (const info of Object.values(MODE_INFO)) {
      expect(html).toContain(info.plain);
      expect(html).toContain(info.caveat.replace(/'/g, "&#x27;"));
      for (const g of info.gets) expect(html).toContain(g);
    }
    expect(html).toContain("Private mode · recommended");
  });
});

describe("ModeRow", () => {
  it("says how the site counts in one line, with the choice folded behind Change", () => {
    const html = renderToStaticMarkup(createElement(ModeRow, { siteId: "s1", mode: "product", live: true }));
    expect(html).toContain('data-mode-row="product"');
    expect(html).toContain("Visits and people");
    expect(html).toContain(MODE_INFO.product.summary);
    expect(html).toContain(">Change<");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="radiogroup"');
  });
});
