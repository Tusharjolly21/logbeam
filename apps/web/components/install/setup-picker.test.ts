import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { selectionOf, SETUP_FEATURES } from "@/lib/install/setup-prompt";

vi.mock("@/app/dashboard/[siteId]/setup-actions", () => ({ turnOnVisitorIds: async () => ({ ok: true }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
const { FEATURE_INFO, SetupPicker, selectionSummary } = await import("./setup-picker");

type Props = Parameters<typeof SetupPicker>[0];

function render(overrides: Partial<Props> = {}): string {
  return renderToStaticMarkup(createElement(SetupPicker, { siteId: "s1", selection: selectionOf(["script"]), onChange: () => {}, productMode: true, prompt: "the prompt", ...overrides }));
}

describe("SetupPicker", () => {
  it("lists every feature as a checkbox in its picked state", () => {
    const html = render({ selection: selectionOf(["script", "revenue"]) });
    expect(html.match(/role="checkbox"/g)).toHaveLength(SETUP_FEATURES.length);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(2);
    for (const f of SETUP_FEATURES) expect(html).toContain(FEATURE_INFO[f].title);
  });

  it("gives every row an icon, never a letter", () => {
    const rows = render().split('role="checkbox"').slice(1);
    for (const row of rows) expect(row.slice(0, row.indexOf("</button>"))).toContain("<svg");
  });

  it("shows what already works as done, with no checkbox, and Set it up again in its menu", () => {
    const marks = { vitals: { tone: "good" as const, label: "On", detail: "Data is coming in" }, crawlers: { tone: "waiting" as const, label: "No report yet", detail: "Key made Dec 9." } };
    const html = render({ marks });
    expect(html.match(/role="checkbox"/g)).toHaveLength(SETUP_FEATURES.length - 2);
    expect(html).toContain('data-done="vitals"');
    expect(html).toContain('title="Key made Dec 9."');
    expect(html).toContain(">No report yet<");
    expect(html).toContain("More for Web vitals");
    expect(html).toContain("Add more to your site");
    expect(render()).not.toContain("data-done");
  });

  it("turns a done feature back into a ticked row once picked again", () => {
    const html = render({ marks: { vitals: { tone: "good", label: "On", detail: "" } }, selection: selectionOf(["vitals"]) });
    expect(html).not.toContain('data-done="vitals"');
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
  });

  it("select all picks only what is not set up yet, and goes away when everything is", () => {
    const on = { tone: "good" as const, label: "On", detail: "" };
    const allDone = Object.fromEntries(SETUP_FEATURES.map((f) => [f, on]));
    const html = render({ marks: allDone, selection: selectionOf([]), prompt: null });
    expect(html).not.toContain("Select all");
    expect(html).toContain("Everything here is set up.");
  });

  it("offers select all, or clear once everything is picked", () => {
    expect(render()).toContain(">Select all<");
    expect(render({ selection: selectionOf(SETUP_FEATURES) })).toContain(">Clear<");
  });

  it("asks to turn on visitor ids only when People or Payments is picked on a site without them", () => {
    expect(render({ productMode: false })).not.toContain("Turn on visitor ids first");
    const html = render({ productMode: false, selection: selectionOf(["identify", "revenue"]) });
    expect(html).toContain("Turn on visitor ids first");
    expect(html).toContain("Signed-in users and Payments need an anonymous id");
    expect(render({ productMode: true, selection: selectionOf(["identify"]) })).not.toContain("Turn on visitor ids first");
  });
});

describe("SetupPicker copy bar", () => {
  it("copies the same prompt from under the list, and can't while nothing is picked", () => {
    const html = render({ selection: selectionOf(["script", "events"]) });
    expect(html).toContain("One prompt for tracking script and key actions.");
    expect(html).toContain("Copy prompt");
    const none = render({ selection: selectionOf([]), prompt: null });
    expect(none).toContain("Pick at least one thing above.");
    expect(none).toMatch(/<button type="button" disabled="" class="btn btn-primary/);
  });
});

describe("selectionSummary", () => {
  it("says what the one prompt covers", () => {
    expect(selectionSummary([])).toBe("Pick at least one thing below.");
    expect(selectionSummary(["script"])).toContain("where the script goes");
    expect(selectionSummary(["script", "vitals", "events"])).toBe("One prompt for tracking script, web vitals and key actions.");
    expect(selectionSummary(["script", "identify", "revenue"])).toBe("One prompt for tracking script, signed-in users and payments. Parts that don't fit your site are skipped.");
  });
});
