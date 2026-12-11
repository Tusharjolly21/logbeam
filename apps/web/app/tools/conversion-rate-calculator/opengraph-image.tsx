import { CONVERSION_RATE_PAGE } from "@/lib/tools/conversion-rate-guide";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = `${CONVERSION_RATE_PAGE.title} by LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Free tool", title: CONVERSION_RATE_PAGE.image.title, subtitle: CONVERSION_RATE_PAGE.image.subtitle });
}
