import { notFound } from "next/navigation";
import { COMPETITORS, compareTitle, competitor } from "@/lib/compare/competitors";
import { markBadge, pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = "LogBeam compared with another analytics tool";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return COMPETITORS.map((c) => ({ slug: c.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const c = competitor((await params).slug);
  if (!c) notFound();
  return pageImage({ eyebrow: "Compare", title: compareTitle(c), subtitle: "An honest comparison.", badge: markBadge(c.mark, c.name) });
}
