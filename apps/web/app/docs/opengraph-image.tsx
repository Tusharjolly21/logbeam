import { DOCS_HUB } from "@/lib/docs/seo";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/spike-card";

export const alt = `${DOCS_HUB.title} · LogBeam docs`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Docs", title: DOCS_HUB.title, subtitle: "One script tag, under 2 KB." });
}
