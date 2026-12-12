import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/login/actions", () => ({ logout: vi.fn(), switchWorkspace: vi.fn() }));

const { UserMenu } = await import("./user-menu");

const render = (variant: "avatar" | "row") => renderToStaticMarkup(createElement(UserMenu, { email: "a@b.co", name: "Tushar", variant }));

describe("UserMenu", () => {
  it.each(["avatar", "row"] as const)("%s: ends with Log out, a submit button set apart by its own rule", (variant) => {
    const html = render(variant);
    const logOut = html.lastIndexOf("Log out</button>");
    expect(logOut).toBeGreaterThan(html.lastIndexOf("Notifications</a>"));
    const form = html.slice(html.lastIndexOf("<form", logOut), logOut);
    expect(form).toContain("border-t");
    expect(form).toContain('type="submit"');
  });
});

describe("UserMenu panel width", () => {
  it("row: as wide as the sidebar below lg (no spilling past the phone sheet), w-72 from lg", () => {
    const html = renderToStaticMarkup(createElement(UserMenu, { email: "a@b.co", variant: "row" }));
    expect(html).toMatch(/class="[^"]*inset-x-0[^"]*lg:w-72/);
  });
});
