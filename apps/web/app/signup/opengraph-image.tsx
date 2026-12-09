import { DEFAULT_CATALOG } from "@logbeam/billing";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/spike-card";

export const alt = "Sign up for LogBeam";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Privacy-friendly analytics, script under 2 KB", title: `Start your ${DEFAULT_CATALOG.trial.days}-day`, subtitle: "free trial. No card." });
}
