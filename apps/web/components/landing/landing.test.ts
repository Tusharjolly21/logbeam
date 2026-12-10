import { DEFAULT_CATALOG } from "@logbeam/billing";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { publicPages } from "@/lib/marketing/public-pages";
import { describe, expect, it } from "vitest";
import { AI_CLIENTS, FAQ, FRAMEWORKS, NAV, PAYMENT_PROVIDERS, SOURCE_PUBLIC, SOURCE_URL } from "@/lib/marketing/content";
import { HOME_DESCRIPTION } from "@/lib/marketing/seo";
import { SiteFooter } from "./site-footer";
import { pricingView } from "@/lib/marketing/pricing";
import { Landing } from "./landing";

const html = renderToStaticMarkup(createElement(Landing, { pricing: pricingView(DEFAULT_CATALOG) }));
const text = html.replace(/<[^>]+>/g, " ");
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

describe("Landing (server render)", () => {
  it("has exactly one h1, the headline", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(text).toContain("See which visits");
  });

  it("shows the world maps on labelled sample data", () => {
    expect(html).toContain('id="world"');
    expect(text).toContain("Sample data");
    expect(html).toContain("Dotted world map of sample visitors by country.");
    expect(text).toContain("IP addresses are never stored");
  });

  it("explains what LogBeam does with Google Search Console data, as Google's app review asks", () => {
    expect(text).toContain("Google Search Console");
    expect(text).toContain("read-only access");
    expect(html).toContain('href="/privacy#google"');
  });

  it("has a section for every header link to the home page", () => {
    // "/#features": the header and footer also work from the legal pages and the docs.
    for (const n of NAV.filter((l) => l.href.startsWith("/#"))) expect(html).toContain(`id="${n.href.slice(2)}"`);
  });

  it("only links to pages that exist, to sections on the page, or to the source", () => {
    const legal = ["/privacy", "/terms", "/privacy#cookies", "/privacy#google"];
    const allowed = ["/", "/signup", "/login", "#main", "#features", SOURCE_URL, ...legal, ...NAV.map((n) => n.href), ...publicPages().map((p) => p.path)];
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
    expect(hrefs.length).toBeGreaterThan(10);
    for (const h of hrefs) expect(allowed).toContain(h);
  });

  it.runIf(!SOURCE_PUBLIC)("makes no open source claim and links no code while the repository is private", () => {
    const footer = renderToStaticMarkup(createElement(SiteFooter));
    for (const page of [html, footer]) {
      expect(page).not.toContain(SOURCE_URL);
      const words = page.replace(/<[^>]+>/g, " ");
      expect(words).not.toMatch(/open source|open-source|self-host|host it yourself|host it myself/i);
      expect(words).not.toMatch(/\bMIT\b/);
    }
    expect(HOME_DESCRIPTION).not.toMatch(/open source/i);
    expect(FAQ.map((f) => f.q)).not.toContain("Can I host it myself?");
  });

  it("prices the default plan from the billing catalog", () => {
    const plan = DEFAULT_CATALOG.plans[1]!; // the slider starts on the second rung
    expect(text).toContain(plan.name);
    expect(text).toContain(`$${plan.priceCents.month / 100}`);
    expect(text).toContain(`${DEFAULT_CATALOG.trial.days}-day free trial`);
  });

  it("renders every answer, so the page is complete without JavaScript", () => {
    const plain = decode(text);
    for (const f of FAQ) {
      expect(plain).toContain(f.q);
      expect(plain).toContain(f.a);
    }
  });

  it("never prints a broken value", () => {
    expect(text).not.toMatch(/\b(undefined|NaN)\b/);
  });

  it("labels the sample dashboard as sample data", () => {
    expect(text).toContain("Sample data");
  });

  it("shows the logo next to every framework, payment provider and AI assistant it names", () => {
    for (const t of [...FRAMEWORKS, ...PAYMENT_PROVIDERS, ...AI_CLIENTS]) expect(html).toContain(`data-brand="${t.id}"`);
    expect(text).toContain("Works with what you already use");
  });
});
