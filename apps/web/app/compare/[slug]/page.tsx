import { DEFAULT_CATALOG } from "@logbeam/billing";
import { notFound } from "next/navigation";
import { ComparePage } from "@/components/compare/compare-page";
import { comparePath, compareTitle, competitor, COMPETITORS, logbeamColumn } from "@/lib/compare/competitors";
import { compareMetadata } from "@/lib/compare/seo";
import { docsJsonLd } from "@/lib/docs/seo";
import { jsonLdScript } from "@/lib/marketing/seo";

type Params = Promise<{ slug: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return COMPETITORS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Params }) {
  const c = competitor((await params).slug);
  return c ? compareMetadata(c) : {};
}

/** /compare/<product>: LogBeam next to one other analytics tool. */
export default async function CompareProductPage({ params }: { params: Params }) {
  const c = competitor((await params).slug);
  if (!c) notFound();
  const crumbs = [
    { href: "/", label: "LogBeam" },
    { href: "/compare", label: "Compare" },
    { href: comparePath(c), label: c.name },
  ];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(process.env, crumbs)) }} />
      <ComparePage c={c} ours={logbeamColumn(DEFAULT_CATALOG)} title={compareTitle(c)} />
    </>
  );
}
