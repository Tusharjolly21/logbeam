import type { MetadataRoute } from "next";
import { sitemap as sitemapFor } from "@/lib/marketing/seo";

export const dynamic = "force-dynamic"; // LOGBEAM_APP_URL is read at run time

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapFor(process.env);
}
