import type { Metadata } from "next";
import Link from "next/link";
import { CompanyMain, PageIntro } from "@/components/company/page-intro";
import { IconTile } from "@/components/icon-tile";
import { Icon } from "@/components/landing/icon";
import { ClosingCta, SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { DEFAULT_CATALOG } from "@logbeam/billing";
import { ABOUT_PAGE, COMPANY_FACTS, PRINCIPLES } from "@/lib/marketing/about";
import { companyMetadata } from "@/lib/marketing/seo";

export const metadata: Metadata = companyMetadata(ABOUT_PAGE);

export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <CompanyMain>
        <PageIntro icon="bulb" kicker="About" title="Analytics that shows what works.">
          LogBeam is privacy-friendly web and product analytics. It follows a visit from the first click to the paid plan, so you can see which pages, sources and campaigns bring customers, not just traffic.
        </PageIntro>

        <section aria-labelledby="principles" className="mt-16">
          <h2 id="principles" className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
            What we hold to
          </h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PRINCIPLES.map((p) => (
              <li key={p.title} className="card p-6">
                <IconTile>
                  <Icon name={p.icon} />
                </IconTile>
                <h3 className="mt-4 font-semibold">{p.title}</h3>
                <p className="mt-1.5 text-[0.95rem] leading-relaxed text-muted">{p.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="facts" className="mt-16 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-12">
          <div>
            <h2 id="facts" className="font-display text-2xl font-semibold tracking-[-0.02em]">
              LogBeam at a glance
            </h2>
            <p className="mt-3 leading-relaxed text-muted">
              The facts people ask for most. For anything else, the{" "}
              <Link href="/contact" className="font-medium text-ink hover:underline">
                contact page
              </Link>{" "}
              reaches a person.
            </p>
            <ul className="mt-6 flex flex-wrap gap-2">
              {[
                { href: "/pricing", label: "Pricing", icon: "card" as const },
                { href: "/privacy", label: "Privacy", icon: "shield" as const },
                { href: "/terms", label: "Terms", icon: "file" as const },
                { href: "/refunds", label: "Refunds", icon: "coin" as const },
              ].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-flex h-9 items-center gap-2 rounded-full border border-line px-4 text-sm text-muted transition-colors hover:text-ink">
                    <Icon name={l.icon} width={15} height={15} aria-hidden />
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <dl className="card divide-y divide-line">
            {COMPANY_FACTS.map((f) => (
              <div key={f.label} className="flex items-start gap-3.5 px-5 py-4">
                <IconTile size="sm">
                  <Icon name={f.icon} />
                </IconTile>
                <dt className="w-32 shrink-0 pt-1 text-sm text-muted max-sm:w-24">{f.label}</dt>
                <dd className="min-w-0 pt-1 text-sm font-medium">
                  {f.href ? (
                    <a href={f.href} className="break-words hover:text-accent">
                      {f.value}
                    </a>
                  ) : (
                    f.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </CompanyMain>
      <ClosingCta trialDays={DEFAULT_CATALOG.trial.days} />
      <SiteFooter />
    </>
  );
}
