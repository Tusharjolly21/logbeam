import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { EventsReport } from "@/lib/dashboard/events";

vi.mock("@/app/dashboard/[siteId]/setup-actions", () => ({ turnOnVisitorIds: async () => ({ ok: true }) }));
const { EventsCard } = await import("./events-card");

type Props = Parameters<typeof EventsCard>[0];

const none = { kind: "names", rows: [] } as unknown as EventsReport;
const some = { kind: "names", rows: [{ key: "signup", visitors: 3, events: 4 }] } as unknown as EventsReport;

const render = (over: Partial<Props>) =>
  renderToStaticMarkup(createElement(EventsCard, { report: none, params: {}, basePath: "/dashboard/s1", setupPrompt: "Track key actions.", ...over }));

describe("EventsCard", () => {
  it("says when the last event came in, without setup steps, for a site that has sent custom events before", () => {
    const html = render({ empty: { kind: "quiet", lastDay: "Dec 9" } });
    expect(html).toContain("No custom events in this period");
    expect(html).toContain("The last one came in on Dec 9.");
    expect(html).not.toContain("Copy prompt");
  });

  it("shows the setup steps for a site that never sent one", () => {
    const html = render({ empty: { kind: "setup", neverSeen: true } });
    expect(html).toContain("No custom events yet");
    expect(html).toContain("Copy prompt");
  });

  it("keeps the period wording when storage could not tell", () => {
    const html = render({ empty: { kind: "setup", neverSeen: false } });
    expect(html).toContain("No custom events in this period");
    expect(html).toContain("Copy prompt");
  });

  it("lists events when there are some, whatever the empty state", () => {
    const html = render({ report: some, empty: { kind: "setup", neverSeen: true } });
    expect(html).toContain("signup");
    expect(html).not.toContain("Copy prompt");
  });
});
