import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";
import { UTM_PAGE } from "@/lib/tools/utm-guide";

export const alt = `${UTM_PAGE.title} by LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Free tool", title: UTM_PAGE.image.title, subtitle: UTM_PAGE.image.subtitle });
}
