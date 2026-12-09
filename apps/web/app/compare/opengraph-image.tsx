import { COMPARE_HUB } from "@/lib/compare/seo";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = `${COMPARE_HUB.title} with Google Analytics, Plausible and Fathom`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Compare", title: COMPARE_HUB.title, subtitle: "Side by side, with sources." });
}
