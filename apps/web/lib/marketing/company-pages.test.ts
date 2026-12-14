import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "@/components/landing/site-footer";
import { REFUND_WINDOW_DAYS } from "../legal/content";
import { ABOUT_PAGE, COMPANY_FACTS, PRINCIPLES } from "./about";
import { HELLO_EMAIL, SUPPORT_EMAIL } from "./company";
import { MERCHANTS, SELLER } from "./merchant";
import { CONTACT_CHANNELS, CONTACT_PAGE, CONTACT_SHORTCUTS, initialTopic } from "./contact-page";
import { FAQ, NAV, SOURCE_PUBLIC } from "./content";
import { PRIVATE_PATHS } from "./crawl-rules";
import { BILLING_FAQ, PRICING_PAGE } from "./pricing-page";
import { publicPages } from "./public-pages";
import { companyMetadata } from "./seo";

const COMPANY_PATHS = ["/pricing", "/about", "/contact", "/refunds"];

describe("company pages", () => {
  it("are all indexable, in the sitemap list, and not under a private path", () => {
    const paths = publicPages().map((p) => p.path);
    for (const path of COMPANY_PATHS) {
      expect(paths).toContain(path);
      expect(PRIVATE_PATHS.some((p) => path.startsWith(p))).toBe(false);
    }
    for (const page of [CONTACT_PAGE, ABOUT_PAGE, PRICING_PAGE]) {
      const meta = companyMetadata(page);
      expect(meta.robots).toMatchObject({ index: true });
      expect(meta.alternates?.canonical).toBe(page.path);
      expect(page.description.length).toBeLessThanOrEqual(160);
      expect(page.title.length).toBeLessThanOrEqual(60);
    }
  });

  it("links every company and legal page from the footer, and pricing from the header", () => {
    const footer = renderToStaticMarkup(createElement(SiteFooter));
    for (const path of ["/about", "/contact", "/refunds", "/privacy", "/terms", "/pricing"]) expect(footer).toContain(`href="${path}"`);
    expect(NAV.find((n) => n.label === "Pricing")?.href).toBe("/pricing");
  });
});

describe("contact page", () => {
  it("lists both logbeam.io inboxes and the seller's, and links only to public pages", () => {
    expect(CONTACT_CHANNELS.map((c) => c.email)).toEqual([SUPPORT_EMAIL, HELLO_EMAIL, "support@dodopayments.com"]);
    // The seller shows its real logo (BrandMark), never a letter tile.
    expect(CONTACT_CHANNELS.find((c) => c.email === SELLER.supportEmail)?.icon).toBe("dodo");
    const pages = new Set(publicPages().map((p) => p.path));
    for (const s of CONTACT_SHORTCUTS) expect(pages.has(s.href) || s.href.startsWith("/demo")).toBe(true);
  });

  it("preselects a topic only from the known list", () => {
    expect(initialTopic("billing")).toBe("billing");
    expect(initialTopic(["privacy", "x"])).toBe("privacy");
    expect(initialTopic("<script>")).toBe("support");
    expect(initialTopic(undefined)).toBe("support");
  });
});

describe("pricing page", () => {
  it("answers billing questions with the same trial answer as the home page and the policy's refund window", () => {
    expect(BILLING_FAQ).toContain(FAQ.find((f) => f.q === "How does the free trial work?"));
    const words = BILLING_FAQ.map((f) => f.a).join(" ");
    expect(words).toContain(`within ${REFUND_WINDOW_DAYS} days`);
    expect(words).toContain("Dodo Payments, our merchant of record");
    expect(words).not.toContain(MERCHANTS.polar.name);
    expect(new Set(BILLING_FAQ.map((f) => f.q)).size).toBe(BILLING_FAQ.length);
  });
});

describe("about page", () => {
  it.runIf(!SOURCE_PUBLIC)("makes no open source claim", () => {
    const words = [ABOUT_PAGE.description, ...PRINCIPLES.flatMap((p) => [p.title, p.body]), ...COMPANY_FACTS.map((f) => f.value)].join(" ");
    expect(words).not.toMatch(/open source|open-source|self-host|\bMIT\b/i);
  });

  it("names the seller, its currency count and both contact addresses", () => {
    const facts = COMPANY_FACTS.map((f) => f.value).join(" ");
    expect(facts).toContain("Sold through Dodo Payments, our merchant of record, in 81 currencies");
    expect(facts).toContain(SUPPORT_EMAIL);
    expect(facts).toContain(HELLO_EMAIL);
  });
});
