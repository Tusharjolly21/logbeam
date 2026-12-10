import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CODING_AGENTS } from "@/lib/install/agents";
import { installView } from "@/lib/install-status/status";
import type { InstallStepsProps } from "./install-panel";

vi.mock("@/app/dashboard/[siteId]/setup-actions", () => ({ turnOnVisitorIds: async () => ({ ok: true }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
const { InstallSteps } = await import("./install-panel");

const TAG = '<script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_abc"></script>';
const now = "2026-12-09T07:00:00.000Z";

function render(overrides: Partial<InstallStepsProps> = {}): string {
  const props: InstallStepsProps = {
    domain: "nexus-ui.com",
    prompt: `Add LogBeam analytics to this project.\n${TAG}`,
    tags: TAG,
    publicKey: "lb_live_abc",
    modeLabel: "Private mode, no cookies",
    view: installView({ now, state: "on_hold", lastEventAt: null }, "nexus-ui.com"),
    promptHint: "It has your key and says where the script goes for your framework.",
    ...overrides,
  };
  return renderToStaticMarkup(createElement(InstallSteps, props));
}

describe("InstallSteps", () => {
  it("leads with the three steps and a Copy prompt button", () => {
    const html = render();
    expect(html).toContain('aria-label="Install steps"');
    expect(html.match(/<li /g)).toHaveLength(3);
    expect(html).toContain("Copy the setup prompt");
    expect(html).toContain("Copy prompt");
    expect(html).toContain("Paste it into your coding agent");
    expect(html).toContain("Open nexus-ui.com");
  });

  it("shows every agent by its logo and name, never a letter", () => {
    const html = render();
    for (const a of CODING_AGENTS) expect(html).toContain(`aria-label="${a.name}"`);
    const items = html.match(/role="listitem"[^>]*>(.*?)<\/span>/g) ?? [];
    expect(items).toHaveLength(CODING_AGENTS.length);
    for (const item of items) expect(item).toMatch(/<svg|<img[^>]+src="\/logos\//);
  });

  it("keeps the prompt text and the raw tags folded away until asked for", () => {
    const html = render();
    expect(html).not.toContain("data-key=");
    expect(html).toContain('aria-expanded="false" aria-controls="install-prompt"');
    expect(html).toContain("Add it by hand instead");
  });

  it("says it is waiting until the first event, then live", () => {
    expect(render()).toContain("Waiting");
    const live = render({ view: installView({ now, state: "live", lastEventAt: "2026-12-09T06:57:00.000Z" }, "nexus-ui.com") });
    expect(live).toContain("Receiving events");
    expect(live).toContain("Last event 3m ago.");
    expect(live).toContain(">Live<");
    expect(live).not.toContain("Open nexus-ui.com");
  });

  it("shows the picker under the steps on the full page", () => {
    expect(render({ picker: createElement("div", { id: "picker-slot" }) })).toContain('id="picker-slot"');
  });

  it("can't copy or read the prompt while nothing is picked", () => {
    const html = render({ prompt: null, promptHint: "Pick at least one thing below." });
    expect(html).toContain("Pick at least one thing below.");
    expect(html).toMatch(/<button type="button" disabled="" class="btn btn-primary/);
    expect(html).toMatch(/<button type="button" disabled="" aria-expanded="false" aria-controls="install-prompt"/);
  });

  it("in compact form shows only the steps, with a link to the full setup", () => {
    const html = render({ compact: true, moreHref: "/dashboard/s1/install", picker: createElement("div", { id: "picker-slot" }) });
    expect(html).toContain("Copy prompt");
    expect(html).toContain('href="/dashboard/s1/install"');
    expect(html).not.toContain("picker-slot");
    expect(html).not.toContain("Add it by hand instead");
  });

  it("offers the dashboard once the first visit has arrived", () => {
    const waiting = render({ doneHref: "/dashboard/s1" });
    expect(waiting).not.toContain("Open dashboard");
    const live = render({ doneHref: "/dashboard/s1", view: installView({ now, state: "live", lastEventAt: now }, "nexus-ui.com") });
    expect(live).toContain('href="/dashboard/s1"');
    expect(live).toContain("Open dashboard");
  });
});
