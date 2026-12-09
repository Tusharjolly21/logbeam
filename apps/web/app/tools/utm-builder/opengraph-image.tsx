import { UTM_PAGE } from "@/lib/tools/utm-guide";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = `${UTM_PAGE.title} by LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Free tool", title: "UTM builder", subtitle: "Campaign links in seconds." });
}
