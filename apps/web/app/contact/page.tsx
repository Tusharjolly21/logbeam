import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/brand-chip";
import { CompanyMain, PageIntro } from "@/components/company/page-intro";
import { IconTile } from "@/components/icon-tile";
import { Icon } from "@/components/landing/icon";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { REPLY_TIME } from "@/lib/marketing/company";
import { CONTACT_CHANNELS, CONTACT_PAGE, CONTACT_SHORTCUTS, initialTopic, isMerchantIcon } from "@/lib/marketing/contact-page";
import { companyMetadata } from "@/lib/marketing/seo";
import { turnstileConfig } from "@/lib/turnstile";
import { ContactForm } from "./contact-form";

// The bot check's keys are read at request time.
export const dynamic = "force-dynamic";
export const metadata: Metadata = companyMetadata(CONTACT_PAGE);

export default async function ContactPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const topic = initialTopic((await searchParams).topic);
  return (
    <>
      <SiteHeader />
      <CompanyMain>
        <PageIntro icon="mail" kicker="Contact" title="Talk to a person.">
          Questions about LogBeam, a bill or your data? Write to us and someone who builds LogBeam replies {REPLY_TIME}.
        </PageIntro>

        <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10">
          <section aria-labelledby="form-title" className="tray">
            <div className="tray-body relative p-5 sm:p-8">
              <h2 id="form-title" className="mb-6 flex items-center gap-3 font-display text-xl font-semibold tracking-[-0.02em]">
                <IconTile size="sm">
                  <Icon name="note" />
                </IconTile>
                Send a message
              </h2>
              <ContactForm turnstileSiteKey={turnstileConfig()?.siteKey} initialTopic={topic} />
            </div>
          </section>

          <aside className="space-y-8">
            <section aria-labelledby="email-title">
              <h2 id="email-title" className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                Or email us
              </h2>
              <ul className="card mt-3 divide-y divide-line">
                {CONTACT_CHANNELS.map((c) => (
                  <li key={c.email} className="flex gap-3.5 p-4">
                    {isMerchantIcon(c.icon) ? (
                      <span aria-hidden className="icon-tile flex size-9 shrink-0 items-center justify-center rounded-[11px]">
                        <BrandMark id={c.icon} size={18} />
                      </span>
                    ) : (
                      <IconTile>
                        <Icon name={c.icon} />
                      </IconTile>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{c.title}</p>
                      <p className="mt-0.5 text-sm leading-relaxed text-muted">{c.body}</p>
                      <a href={`mailto:${c.email}`} className="mt-1.5 inline-block break-all text-sm font-medium text-accent hover:underline">
                        {c.email}
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <nav aria-labelledby="shortcuts-title">
              <h2 id="shortcuts-title" className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                Quick answers
              </h2>
              <ul className="mt-3 space-y-1 text-sm">
                {CONTACT_SHORTCUTS.map((s) => (
                  <li key={s.href}>
                    <Link href={s.href} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-ink">
                      <Icon name={s.icon} width={15} height={15} className="shrink-0" aria-hidden />
                      {s.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        </div>
      </CompanyMain>
      <SiteFooter />
    </>
  );
}
