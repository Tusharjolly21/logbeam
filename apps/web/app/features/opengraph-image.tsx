import { FEATURES_HUB } from "@/lib/features/pages";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = FEATURES_HUB.title;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Features", title: FEATURES_HUB.title, subtitle: "Revenue, AI search, funnels and more." });
}
