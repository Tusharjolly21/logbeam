import { AB_TEST_PAGE } from "@/lib/tools/ab-test-guide";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = `${AB_TEST_PAGE.title} by LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Free tool", title: AB_TEST_PAGE.image.title, subtitle: AB_TEST_PAGE.image.subtitle });
}
