import { DEFAULT_CATALOG } from "@logbeam/billing";
import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/brand-chip";
import { CompanyMain, PageIntro } from "@/components/company/page-intro";
import { Faq } from "@/components/landing/faq";
import { Icon } from "@/components/landing/icon";
import { Pricing } from "@/components/landing/pricing";
import { FromPrice } from "@/components/landing/from-price";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { pricingView } from "@/lib/marketing/pricing";
import { SELLER } from "@/lib/marketing/merchant";
import { BILLING_FAQ, PRICING_PAGE } from "@/lib/marketing/pricing-page";
import { companyMetadata, jsonLdScript } from "@/lib/marketing/seo";

export const metadata: Metadata = companyMetadata(PRICING_PAGE);

const LINKS = [
  { href: "/refunds", label: "Refund and cancellation policy", icon: "coin" },
  { href: "/terms#plans", label: "Trial, plans and payment terms", icon: "file" },
  { href: "/contact?topic=sales", label: "Ask us a question", icon: "mail" },
] as const;

export default function PricingPage() {
  const view = pricingView(DEFAULT_CATALOG);
  const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: BILLING_FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqLd) }} />
      <SiteHeader />
      <CompanyMain>
        <PageIntro center icon="card" kicker="Pricing" title="Simple, honest pricing.">
          From <FromPrice priceCents={{ month: view.tiers[0]!.price.month.totalCents, year: view.tiers[0]!.price.year.totalCents }} /> a month. Pay for the events you send, and get every feature on every plan, with a {view.trialDays}-day free trial.
        </PageIntro>
        <Pricing view={view} />
        <p className="mx-auto mt-6 flex max-w-3xl flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-sm text-muted">
          Prices show in your own currency ({SELLER.currencyCount} currencies) and you can pick another. Pay by {SELLER.paymentMethods}.
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <BrandMark id={SELLER.id} size={14} />
            {SELLER.name}
          </span>
          handles checkout, invoices and tax as our merchant of record.
        </p>

        <section aria-labelledby="billing-faq" className="mt-24">
          <h2 id="billing-faq" className="text-center font-display text-[clamp(1.75rem,3.5vw,2.5rem)] font-semibold tracking-[-0.03em]">
            Billing questions
          </h2>
          <Faq items={BILLING_FAQ} className="mt-10" />
          <ul className="mx-auto mt-8 flex max-w-3xl flex-wrap justify-center gap-2">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-flex h-9 items-center gap-2 rounded-full border border-line px-4 text-sm text-muted transition-colors hover:text-ink">
                  <Icon name={l.icon} width={15} height={15} aria-hidden />
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </CompanyMain>
      <SiteFooter />
    </>
  );
}
