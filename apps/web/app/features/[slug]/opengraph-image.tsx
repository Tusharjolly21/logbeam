import { notFound } from "next/navigation";
import { feature, FEATURES } from "@/lib/features/pages";
import { markBadge, pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = "A LogBeam feature";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return FEATURES.map((f) => ({ slug: f.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const f = feature((await params).slug);
  if (!f) notFound();
  return pageImage({ eyebrow: "Features", title: f.name, subtitle: f.tagline, badge: f.badge ? markBadge(f.badge, f.name) : null });
}
