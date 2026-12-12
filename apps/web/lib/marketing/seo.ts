import type { Metadata, MetadataRoute } from "next";
import type { PlanCatalog } from "@logbeam/billing";
import { LEGAL_EMAIL, type LegalDoc } from "../legal/content";
import { SUPPORT_EMAIL } from "./company";
import { MANIFEST_ICONS } from "../brand/files";
import { siteUrl } from "../site-metadata";
import { PRIVATE_PATHS, PUBLIC_UNDER_PRIVATE } from "./crawl-rules";
import { publicPages } from "./public-pages";

export { PRIVATE_PATHS, PUBLIC_UNDER_PRIVATE };

type Env = Record<string, string | undefined>;

export const HOME_TITLE = "LogBeam: privacy-friendly Google Analytics alternative";
export const HOME_DESCRIPTION =
  "Cookieless analytics with a script under 2 KB. See which visits turn into revenue, track ChatGPT and AI crawler traffic, and ask Claude about your numbers.";

/**
 * The home page is indexed with its own title; every other public page is listed in public-pages.ts. The rest
 * of the app is behind a sign-in (the layout sets `index: false` for those).
 */
export function homeMetadata(): Metadata {
  return {
    title: { absolute: HOME_TITLE },
    description: HOME_DESCRIPTION,
    alternates: { canonical: "/" },
    robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "LogBeam", title: HOME_TITLE, description: HOME_DESCRIPTION, url: "/" },
    twitter: { card: "summary_large_image", title: HOME_TITLE, description: HOME_DESCRIPTION },
  };
}

/** The Privacy Policy and Terms: public, indexed, each its own canonical address. */
export function legalMetadata(doc: Pick<LegalDoc, "path" | "title" | "lead">): Metadata {
  const title = `${doc.title} · LogBeam`;
  return {
    title: { absolute: title },
    description: doc.lead,
    alternates: { canonical: doc.path },
    robots: { index: true, follow: true },
    openGraph: { type: "article", siteName: "LogBeam", title, description: doc.lead, url: doc.path },
  };
}

/** Sign-up and log-in: indexed so a search for "LogBeam sign up" or "LogBeam login" lands on the right page. */
/** A company page (contact, about, pricing): indexed, with its own canonical address. The title is used as it is. */
export function companyMetadata(page: { path: string; title: string; description: string }): Metadata {
  return {
    title: { absolute: page.title },
    description: page.description,
    alternates: { canonical: page.path },
    robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "LogBeam", title: page.title, description: page.description, url: page.path },
  };
}

export function authMetadata(page: { path: "/signup" | "/login" | "/waitlist"; title: string; description: string }): Metadata {
  const title = `${page.title} · LogBeam`;
  return {
    title: { absolute: title },
    description: page.description,
    alternates: { canonical: page.path },
    robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "LogBeam", title, description: page.description, url: page.path },
  };
}

/**
 * schema.org data for the home page, as one graph: the company behind the site, the site itself, the product
 * with one Offer per monthly price, and the FAQ shown on the page (the questions must match what is visible).
 */
export function homeJsonLd(env: Env, catalog: PlanCatalog, faq: readonly { q: string; a: string }[] = []): Record<string, unknown> {
  const url = siteUrl(env).origin;
  const org = `${url}/#organization`;
  const logo = MANIFEST_ICONS.find((i) => i.sizes === "512x512" && i.purpose === "any")!;
  const graph: Record<string, unknown>[] = [
    { "@type": "Organization", "@id": org, name: "LogBeam", url, email: LEGAL_EMAIL, contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: SUPPORT_EMAIL, url: `${url}/contact` }, logo: { "@type": "ImageObject", url: `${url}${logo.src}`, width: 512, height: 512 } },
    { "@type": "WebSite", "@id": `${url}/#website`, name: "LogBeam", url, inLanguage: "en", publisher: { "@id": org } },
    {
      "@type": "SoftwareApplication",
      "@id": `${url}/#software`,
      name: "LogBeam",
      url,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Web analytics",
      operatingSystem: "Web",
      description: HOME_DESCRIPTION,
      publisher: { "@id": org },
      offers: catalog.plans.map((p) => ({
        "@type": "Offer",
        name: `${p.name} events a month`,
        price: (p.priceCents.month / 100).toFixed(2),
        priceCurrency: "USD",
        url: `${url}/pricing`,
      })),
    },
  ];
  if (faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${url}/#faq`,
      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so no value can close the tag. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function robots(env: Env): MetadataRoute.Robots {
  const base = siteUrl(env).origin;
  return { rules: [{ userAgent: "*", allow: [...PUBLIC_UNDER_PRIVATE], disallow: [...PRIVATE_PATHS] }], sitemap: `${base}/sitemap.xml`, host: base };
}

export function sitemap(env: Env): MetadataRoute.Sitemap {
  const base = siteUrl(env).origin;
  return publicPages().map((p) => ({
    url: `${base}${p.path}`,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
    ...(p.lastModified ? { lastModified: p.lastModified } : {}),
  }));
}
