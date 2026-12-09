import { notFound } from "next/navigation";
import { GUIDES, guide } from "@/lib/docs/guides";
import { guideTitle } from "@/lib/docs/seo";
import { markBadge, pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/spike-card";

export const alt = "LogBeam install guide";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const g = guide((await params).slug);
  if (!g) notFound();
  return pageImage({ eyebrow: "Install guide", title: guideTitle(g), subtitle: "One script tag, no cookies.", badge: markBadge(g.mark, g.name) });
}
