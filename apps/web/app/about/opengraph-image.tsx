import { ABOUT_PAGE } from "@/lib/marketing/about";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = ABOUT_PAGE.title;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Company", title: "About LogBeam", subtitle: "Privacy-friendly analytics that shows what works" });
}
