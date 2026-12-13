import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CODING_AGENTS } from "@/lib/install/agents";
import { installView } from "@/lib/install-status/status";
import type { InstallStepsProps } from "./install-panel";

vi.mock("@/app/dashboard/[siteId]/setup-actions", () => ({ turnOnVisitorIds: async () => ({ ok: true }), setSiteMode: async () => ({ ok: true }) }));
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
    modeLabel: "Private mode · visits only",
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

  it("shows the mode row above the steps on the full page only", () => {
    expect(render({ modeRow: createElement("div", { id: "mode-slot" }) })).toContain('id="mode-slot"');
    const html = render({ modeRow: createElement("div", { id: "mode-slot" }) });
    expect(html.indexOf("mode-slot")).toBeLessThan(html.indexOf("Install steps"));
  });

  it("says on step 3 when visits count but the tag still needs the prompt's update", () => {
    const live = installView({ now, state: "live", lastEventAt: now }, "nexus-ui.com");
    expect(render({ view: live, liveHint: "Visits count. Once the prompt has run, they join up with people too." })).toContain("Once the prompt has run");
  });

  it("offers the dashboard once the first visit has arrived", () => {
    const waiting = render({ doneHref: "/dashboard/s1" });
    expect(waiting).not.toContain("Open dashboard");
    const live = render({ doneHref: "/dashboard/s1", view: installView({ now, state: "live", lastEventAt: now }, "nexus-ui.com") });
    expect(live).toContain('href="/dashboard/s1"');
    expect(live).toContain("Open dashboard");
  });
});

describe("InstallPanel with a tag that needs an update", () => {
  it("ticks the script, says why in its row and on step 3, and names the update in step 1", async () => {
    const { InstallPanel } = await import("./install-panel");
    const { installSiteProps } = await import("@/lib/install/panel-props");
    const site = { id: "s1", domain: "nexus-ui.com", publicKey: "lb_live_abc", mode: "product" as const, allowedOrigins: ["https://nexus-ui.com"] };
    const status = { now, state: "live" as const, lastEventAt: now };
    const props = installSiteProps(site, status, { LOGBEAM_APP_URL: "https://logbeam.io" });
    const html = renderToStaticMarkup(createElement(InstallPanel, { ...props, marks: {}, tagOutdated: true }));
    expect(html).toContain("Your tag was added before Product mode");
    expect(html).toContain("Once the prompt has run, they join up with people too.");
    expect(html).toContain("It updates the LogBeam tag on your pages for Product mode.");
    expect(html).toContain('data-mode-row="product"');
    const fine = renderToStaticMarkup(createElement(InstallPanel, { ...props, marks: {} }));
    expect(fine).not.toContain("Your tag was added before Product mode");
    expect(fine).toContain(">On<");
  });
});

describe("afterModeSwitch", () => {
  it("re-picks the script on a live site, so the prompt rewrites the tag for the new mode", async () => {
    const { afterModeSwitch } = await import("./install-panel");
    const { selectionOf } = await import("@/lib/install/setup-prompt");
    expect(afterModeSwitch(selectionOf(["vitals"]), "private", true, {}).script).toBe(true);
    expect(afterModeSwitch(selectionOf(["vitals"]), "private", false, {}).script).toBe(false);
  });
  it("in Product mode also picks signed-in users and payments, unless they already work", async () => {
    const { afterModeSwitch } = await import("./install-panel");
    const { selectionOf } = await import("@/lib/install/setup-prompt");
    const on = { tone: "good" as const, label: "Connected", detail: "" };
    const s = afterModeSwitch(selectionOf([]), "product", true, { revenue: on });
    expect(s.identify).toBe(true);
    expect(s.revenue).toBe(false);
    expect(afterModeSwitch(selectionOf([]), "private", true, {}).identify).toBe(false);
  });
});
