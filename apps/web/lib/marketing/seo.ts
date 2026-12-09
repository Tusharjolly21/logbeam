import type { Metadata, MetadataRoute } from "next";
import type { PlanCatalog } from "@logbeam/billing";
import type { LegalDoc } from "../legal/content";
import { siteUrl } from "../site-metadata";
import { SOURCE_PUBLIC } from "./content";

type Env = Record<string, string | undefined>;

export const HOME_TITLE = "LogBeam: privacy-friendly web and product analytics";
export const HOME_DESCRIPTION =
  (SOURCE_PUBLIC ? "Open source analytics" : "Privacy-friendly analytics") +
  " with a script under 2 KB and no cookies. Realtime, goals, funnels, revenue attribution for Stripe, Dodo Payments and Polar, AI crawler tracking and an MCP server for your AI assistant.";

/**
 * The home page and the legal pages are the only pages search engines should index: everything else is
 * behind a sign-in (the layout sets `index: false` for those).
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

/** schema.org SoftwareApplication for rich results, with one Offer per monthly price. */
export function homeJsonLd(env: Env, catalog: PlanCatalog): Record<string, unknown> {
  const url = siteUrl(env).origin;
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "LogBeam",
    url,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: HOME_DESCRIPTION,
    offers: catalog.plans.map((p) => ({
      "@type": "Offer",
      name: `${p.name} events a month`,
      price: (p.priceCents.month / 100).toFixed(2),
      priceCurrency: "USD",
    })),
  };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so no value can close the tag. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Paths crawlers may not fetch: the app, its API and one-off links from emails. */
export const PRIVATE_PATHS = [
  "/api/",
  "/dashboard",
  "/settings",
  "/billing",
  "/sites",
  "/share",
  "/invite",
  "/unsubscribe",
  "/verify-email",
  "/reset-password",
] as const;

export function robots(env: Env): MetadataRoute.Robots {
  const base = siteUrl(env).origin;
  return { rules: [{ userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] }], sitemap: `${base}/sitemap.xml`, host: base };
}

export function sitemap(env: Env): MetadataRoute.Sitemap {
  const base = siteUrl(env).origin;
  // The home page and the legal pages: sign-in and sign-up pages are not indexed (see homeMetadata).
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
