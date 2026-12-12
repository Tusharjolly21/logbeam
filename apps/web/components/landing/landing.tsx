import type { PricingView } from "@/lib/marketing/pricing";
import { Faq } from "./faq";
import { Features } from "./features";
import { Hero } from "./hero";
import { Install } from "./install";
import { Pricing } from "./pricing";
import { FromPrice } from "./from-price";
import { SectionHeading } from "./section-heading";
import { ClosingCta, SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { WorksWith } from "./works-with";
import { WorldSection } from "./world-section";

/** The public home page, for people who are not signed in. */
export function Landing({ pricing }: { pricing: PricingView }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface-1 focus:px-3 focus:py-2 focus:shadow-[var(--shadow-pop)]">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main">
        <Hero trialDays={pricing.trialDays} />
        <WorksWith />
        <Features />
        <WorldSection />
        <Install />
        <section id="pricing" className="scroll-mt-20 py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading kicker="Pricing" title="Simple, honest pricing.">
              From <FromPrice priceCents={{ month: pricing.tiers[0]!.price.month.totalCents, year: pricing.tiers[0]!.price.year.totalCents }} /> a month. Pay for the events you send, and get every feature on every plan.
            </SectionHeading>
            <Pricing view={pricing} />
          </div>
        </section>
        <section id="faq" className="scroll-mt-20 border-t border-line bg-surface-1 py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading kicker="FAQ" title="Questions, answered." />
            <Faq />
          </div>
        </section>
        <ClosingCta trialDays={pricing.trialDays} />
      </main>
      <SiteFooter />
    </>
  );
}
