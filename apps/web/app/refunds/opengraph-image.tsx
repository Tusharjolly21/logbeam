import { LEGAL_UPDATED, REFUNDS } from "@/lib/legal/content";
import { longDate, pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = `${REFUNDS.title} · LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Legal", title: REFUNDS.title, subtitle: `Updated ${longDate(LEGAL_UPDATED)}` });
}
