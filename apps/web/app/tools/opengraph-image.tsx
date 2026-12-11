import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";
import { TOOLS_HUB } from "@/lib/tools/tool-page";

export const alt = `${TOOLS_HUB.title} by LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Free tools", title: "Free analytics tools", subtitle: "UTM links, A/B tests, conversion rates." });
}
