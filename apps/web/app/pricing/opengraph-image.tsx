import { PRICING_PAGE } from "@/lib/marketing/pricing-page";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = PRICING_PAGE.title;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Pricing", title: "Simple, honest pricing", subtitle: "Every feature on every plan, with a free trial" });
}
