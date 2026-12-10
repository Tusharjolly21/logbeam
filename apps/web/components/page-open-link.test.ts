import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BarList } from "./bar-list";
import { BarTrack } from "./bar-track";
import { eventMark } from "./event-mark";
import { PageOpenLink } from "./page-open-link";

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe("PageOpenLink", () => {
  it("opens the page in a new tab without handing the opener over", () => {
    const html = render(createElement(PageOpenLink, { url: "https://nexus-ui.com/pricing", label: "/pricing" }));
    expect(html).toContain('href="https://nexus-ui.com/pricing"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('aria-label="Open /pricing in a new tab"');
  });

  it("renders nothing when there is no page to open", () => {
    expect(render(createElement(PageOpenLink, { url: null, label: "/" }))).toBe("");
  });
});

describe("BarList page links", () => {
  const rows = [
    { key: "/pricing", visitors: 10, count: 12 },
    { key: "/docs", visitors: 2, count: 2 },
  ];

  it("keeps the row's filter link and adds a separate open link after it", () => {
    const html = render(
      createElement(BarList, {
        rows,
        keyLabel: "Page",
        emptyLabel: "(unknown)",
        href: (k: string) => `/dashboard/s?f_page=${encodeURIComponent(k)}`,
        external: (k: string) => `https://nexus-ui.com${k}`,
      }),
    );
    expect(html).toContain('href="/dashboard/s?f_page=%2Fpricing"');
    expect(html).toContain('href="https://nexus-ui.com/pricing"');
    expect(html.match(/target="_blank"/g)).toHaveLength(2);
  });

  it("has no open links unless asked", () => {
    const html = render(createElement(BarList, { rows, keyLabel: "Page", emptyLabel: "(unknown)" }));
    expect(html).not.toContain("_blank");
  });
});

describe("BarTrack", () => {
  it("draws a full-row track with the share filled in", () => {
    const html = render(createElement(BarTrack, { percent: 25 }));
    expect(html).toContain("background:var(--bar-track)");
    expect(html).toContain("width:25%");
    expect(html).toContain("background:var(--bar-fill)");
  });
});

describe("eventMark", () => {
  it("shows auto events with a plain glyph, not a boxed tile on the bar's edge", () => {
    const html = render(eventMark("outbound_click") as Parameters<typeof render>[0]);
    expect(html).toContain("<svg");
    expect(html).not.toContain("icon-tile");
  });

  it("gives custom events no mark", () => {
    expect(eventMark("signup")).toBeNull();
  });
});
