import { notFound } from "next/navigation";
import { topic, TOPICS } from "@/lib/docs/topics";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = "LogBeam docs";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return TOPICS.map((t) => ({ slug: t.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const t = topic((await params).slug);
  if (!t) notFound();
  return pageImage({ eyebrow: "Docs", title: t.title, subtitle: t.lead.split(". ")[0]!.replace(/\.$/, "") + "." });
}
