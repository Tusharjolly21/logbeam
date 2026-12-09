import { DEFAULT_CATALOG } from "@logbeam/billing";
import { Breadcrumbs, FeatureCard } from "@/components/features/feature-page";
import { Icon } from "@/components/landing/icon";
import { ClosingCta, SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { docsJsonLd } from "@/lib/docs/seo";
import { FEATURES, FEATURES_HUB } from "@/lib/features/pages";
import { featureCrumbs, featuresHubMetadata } from "@/lib/features/seo";
import { jsonLdScript } from "@/lib/marketing/seo";
import { pricingView } from "@/lib/marketing/pricing";

export const metadata = featuresHubMetadata();

/** /features: one card per feature page. */
export default function FeaturesHub() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(process.env, featureCrumbs())) }} />
      <SiteHeader />
      <main id="main">
        <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14">
          <Breadcrumbs crumbs={featureCrumbs()} />
          <header className="mt-8 max-w-3xl">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-surface-1 text-ink shadow-[var(--shadow-card)]">
              <Icon name="sparkle" width={22} height={22} aria-hidden />
            </span>
            <h1 className="mt-6 font-display text-[clamp(2.1rem,4.6vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.035em]">{FEATURES_HUB.title}</h1>
            <p className="mt-4 text-lg leading-relaxed text-muted">{FEATURES_HUB.lead}</p>
          </header>
          <ul className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              // Seven cards: two wide ones fill the 3-column rows (and the first fills the 2-column ones), so no row ends half empty.
              <li key={f.slug} className={i === 0 ? "md:col-span-2" : i === 5 ? "lg:col-span-2" : undefined}>
                <FeatureCard f={f} heading="h2" />
              </li>
            ))}
          </ul>
        </div>
        <ClosingCta trialDays={pricingView(DEFAULT_CATALOG).trialDays} />
      </main>
      <SiteFooter />
    </>
  );
}
