import { AI_CRAWLER_PAGE } from "@/lib/tools/ai-crawler-guide";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = `${AI_CRAWLER_PAGE.title} by LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Free tool", title: AI_CRAWLER_PAGE.image.title, subtitle: AI_CRAWLER_PAGE.image.subtitle });
}
