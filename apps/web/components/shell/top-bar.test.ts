import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BAR_CONTROL, BAR_GLYPH } from "@/lib/ui/top-bar";
import { CommandPalette } from "../command-palette";
import { SiteIcon } from "../site-icon";
import { ThemeToggle } from "../theme-toggle";
import { ShellFrame } from "./shell-frame";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard", useRouter: () => ({ push: () => {}, refresh: () => {} }) }));

/**
 * Dec 11: on phones the top bar mixed a 32px borderless menu button, a 22px site icon, a 38x36 bordered search
 * button and a 32px borderless theme switch. Every control in a top bar is now the same 36px tile.
 */
const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
/** The class list of the first element in `html` whose markup contains `marker`. */
const classOf = (html: string, marker: string) => html.match(new RegExp(`<[^>]*${marker}[^>]*>`))?.[0].match(/class="([^"]*)"/)?.[1] ?? "";

describe("top bar controls", () => {
  it("draws .bar-btn at BAR_CONTROL pixels square", () => {
    const rule = source("../../app/globals.css").match(/\.bar-btn \{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain(`width: ${BAR_CONTROL / 16}rem;`);
    expect(rule).toContain(`height: ${BAR_CONTROL / 16}rem;`);
    expect(rule).toContain("border: 1px solid var(--border);");
  });

  it("makes the menu button a bar tile", () => {
    const html = render(createElement(ShellFrame, { sidebar: null, mobileBar: null, children: null }));
    expect(classOf(html, 'aria-label="Open menu"').split(" ")).toContain("bar-btn");
    expect(classOf(html, 'aria-label="Close menu"').split(" ")).toContain("bar-btn");
  });

  it("makes the search button a bar tile that only widens where it shows its label", () => {
    const html = render(createElement(CommandPalette, { sites: [], canEdit: false, trigger: "button" }));
    const classes = classOf(html, 'aria-haspopup="dialog"').split(" ");
    expect(classes).toContain("bar-btn");
    expect(classes.filter((c) => !c.startsWith("md:"))).toEqual(["bar-btn"]);
  });

  it("makes the theme switch a bar tile, and keeps the borderless one for the sidebar", () => {
    expect(classOf(render(createElement(ThemeToggle)), 'type="button"')).toBe("bar-btn");
    expect(classOf(render(createElement(ThemeToggle, { quiet: true })), 'type="button"')).toBe("icon-btn");
  });

  it("draws the site icon as a tile of the same size, its glyph as big as the buttons' icons", () => {
    for (const remote of [true, false]) {
      const html = render(createElement(SiteIcon, { domain: "example.com", size: BAR_CONTROL, glyph: BAR_GLYPH, remote }));
      expect(html).toContain(`width:${BAR_CONTROL}px;height:${BAR_CONTROL}px`);
      expect(html).toContain(`width="${BAR_GLYPH}"`);
    }
  });

  it("uses only bar tiles in the phone bars of the app and the demo", () => {
    for (const file of ["./app-shell.tsx", "./demo-shell.tsx"]) {
      const bar = source(file).split("const mobileBar")[1]?.split("return (")[0] ?? "";
      expect(bar, file).toContain("size={BAR_CONTROL} glyph={BAR_GLYPH}");
      expect(bar, file).not.toMatch(/ThemeToggle quiet|icon-btn|\bh-8\b/);
    }
  });
});
