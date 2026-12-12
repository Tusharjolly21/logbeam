import { notFound } from "next/navigation";
import { agent, AGENTS } from "@/lib/docs/agents";
import { markBadge, pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = "Use LogBeam from an AI agent";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return AGENTS.map((a) => ({ slug: a.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const a = agent((await params).slug);
  if (!a) notFound();
  return pageImage({
    eyebrow: "AI agents",
    title: a.codes ? `LogBeam in ${a.name}` : `Connect ${a.name} to LogBeam`,
    subtitle: a.codes ? "Install with one prompt. Ask about your traffic." : "Sign in once. Ask about your traffic.",
    badge: markBadge(a.mark, a.name),
  });
}
