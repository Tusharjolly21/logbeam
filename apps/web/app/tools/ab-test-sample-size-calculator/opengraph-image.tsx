import { SAMPLE_SIZE_PAGE } from "@/lib/tools/sample-size-guide";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = `${SAMPLE_SIZE_PAGE.title} by LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Free tool", title: SAMPLE_SIZE_PAGE.image.title, subtitle: SAMPLE_SIZE_PAGE.image.subtitle });
}
