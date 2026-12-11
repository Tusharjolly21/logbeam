import { DEFAULT_CATALOG } from "@logbeam/billing";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = "Join the LogBeam waitlist";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Privacy-friendly analytics, script under 2 KB", title: "Opening soon.", subtitle: `Join the waitlist for a ${DEFAULT_CATALOG.trial.days}-day free trial.` });
}
