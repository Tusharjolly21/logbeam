import { LEGAL_UPDATED, PRIVACY } from "@/lib/legal/content";
import { longDate, pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/spike-card";

export const alt = `${PRIVACY.title} · LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Legal", title: PRIVACY.title, subtitle: `Updated ${longDate(LEGAL_UPDATED)}` });
}
