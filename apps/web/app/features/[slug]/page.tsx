import { DEFAULT_CATALOG } from "@logbeam/billing";
import { notFound } from "next/navigation";
import { FeaturePageView } from "@/components/features/feature-page";
import { feature, FEATURES } from "@/lib/features/pages";
import { featureJsonLd, featureMetadata } from "@/lib/features/seo";
import { jsonLdScript } from "@/lib/marketing/seo";
import { pricingView } from "@/lib/marketing/pricing";

type Params = Promise<{ slug: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return FEATURES.map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({ params }: { params: Params }) {
  const f = feature((await params).slug);
  return f ? featureMetadata(f) : {};
}

/** /features/<slug>: one feature, written for the phrase people search for it by. */
export default async function FeatureRoute({ params }: { params: Params }) {
  const f = feature((await params).slug);
  if (!f) notFound();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(featureJsonLd(process.env, f)) }} />
      <FeaturePageView f={f} trialDays={pricingView(DEFAULT_CATALOG).trialDays} />
    </>
  );
}
