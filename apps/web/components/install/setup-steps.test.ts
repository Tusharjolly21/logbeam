import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CODING_AGENTS } from "@/lib/install/agents";

vi.mock("@/app/dashboard/[siteId]/setup-actions", () => ({ turnOnVisitorIds: async () => ({ ok: true }) }));
const { SetupSteps } = await import("./setup-steps");

type Props = Parameters<typeof SetupSteps>[0];

function render(overrides: Partial<Props> = {}): string {
  return renderToStaticMarkup(
    createElement(SetupSteps, {
      icon: null,
      title: "No signed-in people yet",
      prompt: "Tell LogBeam who is signed in.",
      promptHint: "It adds two small calls.",
      children: "See each of your users by name.",
      ...overrides,
    }),
  );
}

describe("SetupSteps", () => {
  it("says what the page is for, then copy and paste as numbered steps", () => {
    const html = render();
    expect(html).toContain("See each of your users by name.");
    expect(html.match(/<li /g)).toHaveLength(2);
    expect(html).toContain("Copy the prompt");
    expect(html).toContain("Copy prompt");
    expect(html).toContain("Paste it into your coding agent");
    for (const a of CODING_AGENTS) expect(html).toContain(`aria-label="${a.name}"`);
  });

  it("keeps the code out of sight until asked", () => {
    const html = render({ byHand: createElement("code", null, 'logbeam("identify")') });
    expect(html).toContain("Add it by hand instead");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('logbeam("identify")');
    expect(html).not.toContain("Tell LogBeam who is signed in.");
  });

  it("starts with a Turn on step when the site keeps no visitor id, without the jargon", () => {
    const html = render({ turnOn: { siteId: "s1", canEdit: true } });
    expect(html.match(/<li /g)).toHaveLength(3);
    expect(html).toContain("Remember returning visitors");
    expect(html).toContain("Turn on");
    expect(html).not.toMatch(/Product mode|traits/);
  });

  it("tells a viewer who can turn it on", () => {
    const html = render({ turnOn: { siteId: "s1", canEdit: false } });
    expect(html).toContain("Ask an owner or admin");
    expect(html).not.toContain(">Turn on<");
  });

  it("ends with a step in LogBeam when one is needed", () => {
    const html = render({ finish: { title: "Create a crawler key", hint: "Your server sends it.", href: "/dashboard/s1/settings/crawlers", label: "Open" } });
    expect(html.match(/<li /g)).toHaveLength(3);
    expect(html).toContain('href="/dashboard/s1/settings/crawlers"');
  });

  it("compact: one button and the agents, no numbered list", () => {
    const html = render({ compact: true });
    expect(html).not.toContain("<ol");
    expect(html).toContain("Copy prompt");
    expect(html).toContain("Then paste it into your coding agent");
  });
});
