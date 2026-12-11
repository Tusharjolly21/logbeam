import { notFound } from "next/navigation";
import { GLOSSARY_TERMS, glossaryTerm } from "@/lib/glossary/terms";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = "A term from the LogBeam web analytics glossary";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return GLOSSARY_TERMS.map((t) => ({ slug: t.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const t = glossaryTerm((await params).slug);
  if (!t) notFound();
  return pageImage({ eyebrow: "Glossary", title: t.question, subtitle: "What it means, and how LogBeam counts it." });
}
