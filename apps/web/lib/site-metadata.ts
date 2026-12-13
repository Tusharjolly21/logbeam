import type { Metadata, MetadataRoute } from "next";
import { BRAND_COLORS } from "./brand/brand";
import { MANIFEST_ICONS } from "./brand/files";

type Env = Record<string, string | undefined>;

const NAME = "LogBeam";
const DESCRIPTION = "Privacy-friendly web analytics";

/**
 * Bing Webmaster Tools' ownership token for logbeam.io (its "HTML Meta Tag" method). Public by design: it sits in
 * the page. Only logbeam.io itself sends it, so other copies of this app never claim that site.
 */
export const BING_SITE_VERIFICATION = "A945B47B0877E272A31D1A50A49B79E8";
const OWN_HOSTS: ReadonlySet<string> = new Set(["logbeam.io", "www.logbeam.io"]);

/**
 * The app's absolute address, so link previews point at the real share image. LOGBEAM_APP_URL in
 * production; a request's Host header is never trusted for this.
 */
export function siteUrl(env: Env): URL {
  return new URL(env.LOGBEAM_APP_URL || "http://localhost:3000");
}

/**
 * Metadata for every page. Icons, the apple-touch icon and the share image come from the files in
 * app/ (icon.svg, favicon.ico, apple-icon.png, opengraph-image.tsx), which Next.js links itself.
 */
export function siteMetadata(env: Env): Metadata {
  return {
    metadataBase: siteUrl(env),
    title: NAME,
    description: DESCRIPTION,
    applicationName: NAME,
    robots: { index: false },
    openGraph: { type: "website", siteName: NAME, title: NAME, description: DESCRIPTION },
    twitter: { card: "summary_large_image", title: NAME, description: DESCRIPTION },
    appleWebApp: { title: NAME, statusBarStyle: "default" },
    ...(OWN_HOSTS.has(siteUrl(env).hostname) ? { verification: { other: { "msvalidate.01": BING_SITE_VERIFICATION } } } : {}),
  };
}

/** The web app manifest (served at /manifest.webmanifest): name, colours and icons when installed. */
export function siteManifest(): MetadataRoute.Manifest {
  return {
    name: NAME,
    short_name: NAME,
    description: DESCRIPTION,
    start_url: "/dashboard",
    display: "standalone",
    background_color: BRAND_COLORS.paper,
    theme_color: BRAND_COLORS.paper,
    icons: MANIFEST_ICONS.map((i) => ({ ...i })),
  };
}
