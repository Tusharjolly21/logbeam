import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AuthCard } from "./auth-card";

const render = (props: Partial<Parameters<typeof AuthCard>[0]>) =>
  renderToStaticMarkup(createElement(AuthCard, { title: "Email confirmed", subtitle: "Thanks.", children: createElement("a", { href: "/login" }, "Log in"), ...props }));

describe("AuthCard", () => {
  it("puts the title, subtitle and actions in one card", () => {
    const html = render({});
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Email confirmed<\/h1>/);
    expect(html).toContain("Thanks.");
    expect(html).toContain('href="/login"');
    expect(html).toContain("rounded-[24px]");
  });

  it("rests the card on the dotted globe, hidden from screen readers", () => {
    const html = render({});
    expect(html).toMatch(/<div aria-hidden="true" class="[^"]*pointer-events-none[^"]*"[^>]*mask-image/);
  });

  it("sets the icon on a dark app-icon tile on the card's edge", () => {
    const html = render({ icon: createElement("svg", { "data-testid": "check" }) });
    expect(html).toContain('data-testid="check"');
    expect(html).toContain("bg-[#121214]");
    expect(html).toContain("-mt-14");
  });

  it("opens the card with the hero instead of the icon when there is one", () => {
    const html = render({ icon: createElement("svg", { "data-testid": "check" }), hero: createElement("div", { "data-testid": "hero" }) });
    expect(html).toContain('data-testid="hero"');
    expect(html).not.toContain('data-testid="check"');
  });
});
