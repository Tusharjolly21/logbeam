import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LEGAL_DOCS, PRIVACY, TERMS } from "@/lib/legal/content";
import { LegalPage } from "./legal-page";

const render = (doc = PRIVACY) => renderToStaticMarkup(createElement(LegalPage, { doc }));

describe("LegalPage (server render)", () => {
  it("keeps the page column to the screen width, so the subprocessor table scrolls inside its box on a phone", () => {
    // A plain 1fr column grows to the table's 34rem minimum and cuts every paragraph off on a 390px screen.
    expect(render()).toContain("grid-cols-[minmax(0,1fr)]");
    expect(render()).toContain("lg:grid-cols-[15rem_minmax(0,1fr)]");
  });

  it.each(LEGAL_DOCS)("$title: one h1, the short version, and every section with its anchor", (doc) => {
    const html = render(doc);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain(doc.title);
    expect(html).toContain("The short version");
    for (const s of doc.sections) {
      expect(html).toContain(`id="${s.id}"`);
      expect(html).toContain(`href="#${s.id}"`);
    }
  });

  it("marks the open document in the switch between the two", () => {
    const current = [...render(TERMS).matchAll(/<a [^>]*aria-current="page"[^>]*>/g)].map((m) => m[0]);
    expect(current).toHaveLength(1);
    expect(current[0]).toContain('href="/terms"');
  });

  it("renders inline marks as markup, never as raw asterisks or brackets", () => {
    const html = render(PRIVACY);
    expect(html).toContain("<strong");
    expect(html).toContain("<code");
    expect(html).not.toMatch(/\*\*|\]\(/);
    expect(render(TERMS)).toContain('href="/privacy#where"');
  });

  it("shows the cookie table, and the footer links to it", () => {
    const html = render(PRIVACY);
    expect(html).toContain("lb_session");
    expect(html).toContain('href="/privacy#cookies"');
  });

  it("puts an icon on every heading and contents link (no letter tiles)", () => {
    const html = render(TERMS);
    const headings = [...html.matchAll(/<h2 id="[a-z-]+-title"[^>]*>(.*?)<\/h2>/g)].map((m) => m[1]!);
    expect(headings).toHaveLength(TERMS.sections.length);
    for (const h of headings) expect(h).toContain("<svg");
  });
});
