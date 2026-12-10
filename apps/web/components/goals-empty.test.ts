import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/dashboard/[siteId]/setup-actions", () => ({ turnOnVisitorIds: async () => ({ ok: true }) }));
const { GoalsEmpty } = await import("./goals-empty");

const render = (canEdit: boolean, sendsEvents: boolean) =>
  renderToStaticMarkup(createElement(GoalsEmpty, { canEdit, sendsEvents, prompt: "Track key actions.", moreHref: "/dashboard/s1/settings/install?with=events" }));

describe("GoalsEmpty", () => {
  it("asks a site that sends no custom events to set them up", () => {
    const html = render(true, false);
    expect(html).toContain("Copy prompt");
  });

  it("only asks to pick a goal once custom events arrive", () => {
    const html = render(true, true);
    expect(html).toContain("custom events your site already sends");
    expect(html).not.toContain("Copy prompt");
  });

  it("tells viewers who can add goals, with no form or prompt to point at", () => {
    const html = render(false, false);
    expect(html).toContain("Owners, admins and members");
    expect(html).not.toContain("above");
    expect(html).not.toContain("Copy prompt");
  });
});
