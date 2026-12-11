import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KeyIcon } from "../icons";
import { DisclosureRow } from "./disclosure-row";
import { MENU_DANGER, MENU_ITEM } from "./row-menu";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow, StatusPill } from "./settings-ui";

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const tile = createElement(RowTile, null, createElement(KeyIcon));

describe("settings kit", () => {
  it("intro names the page with a heading, its line and the aside", () => {
    const html = render(createElement(SettingsIntro, { icon: createElement(KeyIcon), title: "Revenue", aside: "1 of 3 connected", children: "See which visits paid." }));
    expect(html).toContain("<h2");
    expect(html).toContain("Revenue");
    expect(html).toContain("See which visits paid.");
    expect(html).toContain("1 of 3 connected");
  });

  it("group titles a tray of rows and can carry a hint, a footer and an anchor", () => {
    const html = render(createElement(SettingsGroup, { id: "payments", title: "Payment providers", hint: "Arrive by themselves", footer: "More below", children: createElement(SettingsRow, { icon: tile, title: "Stripe" }) }));
    expect(html).toContain('id="payments"');
    expect(html).toContain("<h3");
    expect(html).toContain("tray-body");
    expect(html).toContain("Arrive by themselves");
    expect(html).toContain("More below");
  });

  it("row tiles are decorative, and a row without a control renders no control slot", () => {
    expect(render(tile)).toContain('aria-hidden="true"');
    const html = render(createElement(SettingsRow, { icon: tile, title: "Server key", hint: "Keep it secret" }));
    expect(html).toContain("Keep it secret");
    expect(html).not.toContain("settings-control");
  });

  it("a wide control fills the bottom of its phone card; a compact one stays at the end of the top line", () => {
    const wide = render(createElement(SettingsRow, { icon: tile, title: "Rule", control: "MENU" }));
    expect(wide).toContain("sm:flex-wrap");
    expect(wide).toMatch(/class="settings-control[^"]*" data-wide=""|data-wide=""[^>]*class="settings-control/);
    const compact = render(createElement(SettingsRow, { icon: tile, title: "Rule", control: "MENU", compact: true }));
    expect(compact).not.toContain("flex-wrap");
    expect(compact).not.toContain("data-wide");
    expect(compact).toContain("MENU");
  });

  it("lays a row out as a phone card: tile and name on the top line, the hint across the card under them", () => {
    const html = render(createElement(SettingsRow, { icon: tile, title: "Server key", hint: "Keep it secret", control: "BTN" }));
    expect(html).toContain("grid-cols-[auto_minmax(0,1fr)_auto]");
    expect(html).toContain("col-start-1 row-start-1");
    expect(html).toMatch(/col-start-2 row-start-1[^"]*">Server key/);
    expect(html).toMatch(/col-span-3 row-start-2[^"]*">Keep it secret/);
  });

  it("group trays turn into separate phone cards", () => {
    const html = render(createElement(SettingsGroup, { title: "Payment providers", children: createElement(SettingsRow, { icon: tile, title: "Stripe" }) }));
    expect(html).toContain("tray settings-tray");
  });

  it("the intro shows its tile from sm only, since the phone rail already shows the page's icon", () => {
    const html = render(createElement(SettingsIntro, { icon: createElement(KeyIcon), title: "Revenue", children: "x" }));
    expect(html).toContain("hidden sm:contents");
  });

  it("status pills carry their tone for each state", () => {
    for (const tone of ["good", "busy", "waiting", "bad", "off"] as const) {
      expect(render(createElement(StatusPill, { tone, children: "x" }))).toContain(`data-tone="${tone}"`);
    }
  });

  it("disclosure rows start closed, say what opens, and point at their panel", () => {
    const html = render(createElement(DisclosureRow, { icon: tile, title: "Add it by hand", label: "Show code", children: "SECRET PANEL" }));
    expect(html).toContain("Show code");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("aria-controls=");
    expect(html).not.toContain("SECRET PANEL");
  });

  it("disclosure rows can start open", () => {
    const html = render(createElement(DisclosureRow, { icon: tile, title: "Example", label: "Show", defaultOpen: true, children: "PANEL" }));
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("PANEL");
    expect(html).toContain("Hide");
  });

  it("a controlled disclosure row follows its open prop over defaultOpen", () => {
    const shut = render(createElement(DisclosureRow, { icon: tile, title: "Add a rule", label: "Add rule", defaultOpen: true, open: false, onOpenChange: () => {}, children: "FORM" }));
    expect(shut).toContain('aria-expanded="false"');
    expect(shut).not.toContain("FORM");
    const open = render(createElement(DisclosureRow, { icon: tile, title: "Add a rule", label: "Add rule", open: true, onOpenChange: () => {}, children: "FORM" }));
    expect(open).toContain('aria-expanded="true"');
    expect(open).toContain("FORM");
  });

  it("the red menu item builds on the plain one", () => {
    expect(MENU_DANGER.startsWith(MENU_ITEM)).toBe(true);
    expect(MENU_DANGER).toContain("text-critical");
  });
});
