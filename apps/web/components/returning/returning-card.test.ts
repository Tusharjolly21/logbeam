import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { returningCardState } from "@/lib/dashboard/returning";
import type { ReturningSplit } from "@/lib/stats/returning";

vi.mock("@/app/dashboard/[siteId]/setup-actions", () => ({ turnOnVisitorIds: async () => ({ ok: true }) }));
const { ReturningCard } = await import("./returning-card");

type Props = Parameters<typeof ReturningCard>[0];

const split = (s: Partial<ReturningSplit>): ReturningSplit => ({ new: 0, returning: 0, unknown: 0, ...s });
const render = (over: Partial<Props>) =>
  renderToStaticMarkup(
    createElement(ReturningCard, {
      split: split({}),
      mode: "product",
      siteId: "s1",
      canEdit: true,
      installHref: "/dashboard/s1/install",
      weeklyHref: "/dashboard/s1/returning",
      filters: [],
      params: { range: "7d" },
      basePath: "/dashboard/s1",
      ...over,
    }),
  );

describe("returningCardState", () => {
  it("shares are of the visits that can be told apart", () => {
    const state = returningCardState(split({ new: 30, returning: 10, unknown: 60 }), "product");
    expect(state).toEqual({
      kind: "data",
      share: 0.25,
      unknown: 60,
      rows: [
        { kind: "returning", visits: 10, share: 0.25 },
        { kind: "new", visits: 30, share: 0.75 },
      ],
    });
  });

  it("never shows Private mode's daily ids as new visitors", () => {
    expect(returningCardState(split({ unknown: 80 }), "private")).toEqual({ kind: "private" });
    expect(returningCardState(split({}), "private")).toEqual({ kind: "private" });
  });

  it("tells a Product mode site with no remembered visits apart from a quiet period", () => {
    expect(returningCardState(split({ unknown: 12 }), "product")).toEqual({ kind: "waiting", unknown: 12 });
    expect(returningCardState(split({}), "product")).toEqual({ kind: "empty" });
  });
});

describe("ReturningCard", () => {
  it("shows the share and links each kind to a filter that keeps the rest of the view", () => {
    const html = render({ split: split({ new: 30, returning: 10 }) });
    expect(html).toContain("25%");
    expect(html).toContain("of visitors had been here before");
    expect(html).toContain('href="/dashboard/s1?f_visitor=returning&amp;range=7d"');
    expect(html).toContain('href="/dashboard/s1?f_visitor=new&amp;range=7d"');
    expect(html).not.toContain("without a remembered visitor");
    expect(html).toContain('href="/dashboard/s1/returning"');
  });

  it("the active kind's link clears the filter", () => {
    const html = render({ split: split({ returning: 10 }), filters: [{ dimension: "visitor", value: "returning" }], params: { range: "7d", f_visitor: "returning" } });
    expect(html).toContain('aria-current="true"');
    expect(html).toContain('href="/dashboard/s1?range=7d">Returning visitors');
  });

  it("says how many visits could not be told apart", () => {
    const html = render({ split: split({ new: 3, returning: 1, unknown: 5 }), mode: "private" });
    expect(html).toContain("5 more visits came in without a remembered visitor");
    expect(html).toContain("Private mode");
  });

  it("explains Private mode and offers to turn remembering on, never 0%", () => {
    const html = render({ split: split({ unknown: 40 }), mode: "private" });
    expect(html).toContain("Can’t tell who came back yet");
    expect(html).toContain("Remember returning visitors");
    expect(html).not.toContain("0%");
    expect(render({ split: split({ unknown: 40 }), mode: "private", canEdit: false })).toContain("Someone who can edit this site can turn it on.");
  });

  it("points a Product mode site without remembered visits at its tag", () => {
    const html = render({ split: split({ unknown: 7 }) });
    expect(html).toContain("Waiting for remembered visitors");
    expect(html).toContain("data-mode=&quot;product&quot;");
    expect(html).toContain('href="/dashboard/s1/install"');
  });
});
