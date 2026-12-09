import { LEGAL_UPDATED, TERMS } from "@/lib/legal/content";
import { longDate, pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/spike-card";

export const alt = `${TERMS.title} · LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Legal", title: TERMS.title, subtitle: `Updated ${longDate(LEGAL_UPDATED)}` });
}
