import type { MetadataRoute } from "next";
import { robots as robotsFor } from "@/lib/marketing/seo";

export const dynamic = "force-dynamic"; // LOGBEAM_APP_URL is read at run time

export default function robots(): MetadataRoute.Robots {
  return robotsFor(process.env);
}
