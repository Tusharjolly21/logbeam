import { HERO } from "@/lib/marketing/content";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/spike-card";

export const alt = "LogBeam: see which visits turn into revenue.";
export const size = OG_SIZE;
export const contentType = "image/png";

/** The share image of the home page, and of any page without its own. Rendered once, at build time. */
export default function Image() {
  return pageImage({ eyebrow: HERO.eyebrow, title: "See which visits", subtitle: "turn into revenue." });
}
