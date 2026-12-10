import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Highlights } from "@/lib/highlights/load";
import { periodWords } from "@/lib/highlights/text";
import { ThingsToKnow } from "./things-to-know";

type Props = Parameters<typeof ThingsToKnow>[0];

const highlights = (h: Partial<Highlights>): Highlights => ({ items: [], comparable: true, visitors: { current: 500, previous: 480 }, ...h });
const render = (over: Partial<Props>) =>
  renderToStaticMarkup(
    createElement(ThingsToKnow, {
      highlights: highlights({}),
      words: periodWords("7d"),
      comparedWith: "Compared with Nov 26 – Dec 2, 2026",
      siteId: "s1",
      params: { range: "7d" },
      trackingSince: new Date("2026-10-01T00:00:00Z"),
      timeZone: "UTC",
      ...over,
    }),
  );
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("ThingsToKnow", () => {
  it("lists each thing as a link to its evidence", () => {
    const html = render({
      highlights: highlights({
        items: [
          { kind: "broken_page", path: "/old-docs", hits: 12, from: "/blog", impact: 24 },
          { kind: "traffic", move: { dimension: "country", key: "BR", current: 14, previous: 0, isNew: true, gone: false, excess: 14 }, page: null, impact: 14 },
        ],
      }),
    });
    expect(text(html)).toContain("2 things to know this week");
    expect(text(html)).toContain("Broken page /old-docs got 12 visits");
    expect(text(html)).toContain("New country: Brazil");
    expect(html).toContain('href="/dashboard/s1/problems?range=7d"');
    expect(html).toContain('href="/dashboard/s1?f_country=BR&amp;range=7d"');
    expect(text(html)).toContain("Compared with Nov 26 – Dec 2, 2026");
  });

  it("says plainly when nothing stands out", () => {
    const t = text(render({}));
    expect(t).toContain("Nothing unusual this week");
    expect(t).toContain("No source, page or country moved much against the rest of your traffic.");
  });

  it("never claims a change before the period before was counted", () => {
    const t = text(render({ highlights: highlights({ comparable: false }), trackingSince: new Date("2026-12-05T10:00:00Z") }));
    expect(t).toContain("Nothing to compare with yet");
    expect(t).toContain("LogBeam started counting this site on Dec 5 at 10:00 AM");
    expect(t).not.toContain("Compared with");
    expect(t).not.toContain("Nothing unusual");
  });

  it("notes that changes are left out when only this period's facts can be shown", () => {
    const t = text(render({ highlights: highlights({ comparable: false, items: [{ kind: "broken_page", path: "/x", hits: 4, from: null, impact: 8 }] }), trackingSince: new Date("2026-12-05T10:00:00Z") }));
    expect(t).toContain("1 thing to know this week");
    expect(t).toContain("changes against the week before are left out");
  });

  it("shows nothing for a site with no visitors in either period", () => {
    expect(render({ highlights: highlights({ visitors: { current: 0, previous: 0 } }) })).toBe("");
  });
});
