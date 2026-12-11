import Link from "next/link";
import { BrandMark } from "@/components/brand-chip";
import { Icon } from "@/components/landing/icon";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { LogoMark } from "@/components/logo";
import { comparePath, compareTitle, COMPETITORS } from "@/lib/compare/competitors";
import { COMPARE_HUB, compareHubMetadata } from "@/lib/compare/seo";
import { docsJsonLd } from "@/lib/docs/seo";
import { jsonLdScript } from "@/lib/marketing/seo";
import { LAUNCH } from "@/lib/marketing/launch";

export const metadata = compareHubMetadata();

const CRUMBS = [
  { href: "/", label: "LogBeam" },
  { href: COMPARE_HUB.path, label: "Compare" },
];

/** /compare: one card per comparison. */
export default function CompareHub() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(docsJsonLd(process.env, CRUMBS)) }} />
      <SiteHeader />
      <main id="main" className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
        <header className="max-w-3xl">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-surface-1 text-ink shadow-[var(--shadow-card)]">
            <Icon name="layers" width={22} height={22} aria-hidden />
          </span>
          <h1 className="mt-6 font-display text-[clamp(2.1rem,4.6vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.035em]">{COMPARE_HUB.title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">{COMPARE_HUB.lead}</p>
        </header>
        <ul className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {COMPETITORS.map((c) => (
            <li key={c.slug}>
              <Link href={comparePath(c)} className="card group flex h-full flex-col p-6 transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong">
                <span className="flex items-center gap-2.5 text-muted">
                  <LogoMark height="13px" />
                  <span className="text-xs">vs</span>
                  <BrandMark id={c.mark} size={20} />
                </span>
                <span className="mt-5 font-display text-xl font-semibold tracking-tight text-ink">{compareTitle(c)}</span>
                <span className="mt-2 flex-1 text-sm leading-relaxed text-muted">{c.lead}</span>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-accent">
                  Read the comparison
                  <Icon name="arrow" width={14} height={14} aria-hidden />
                </span>
              </Link>
            </li>
          ))}
          {/* Seven comparisons and this card fill two rows of four, and four of two. */}
          <li>
            <Link href={LAUNCH.href} className="card group flex h-full flex-col p-6 transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong">
              <span className="flex items-center gap-2.5 text-ink">
                <LogoMark height="13px" />
              </span>
              <span className="mt-5 font-display text-xl font-semibold tracking-tight text-ink">Try it on your own site</span>
              <span className="mt-2 flex-1 text-sm leading-relaxed text-muted">The best comparison is your own numbers. Add LogBeam next to your current tool and look at both for a week.</span>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-accent">
                {LAUNCH.label}
                <Icon name="arrow" width={14} height={14} aria-hidden />
              </span>
            </Link>
          </li>
        </ul>
      </main>
      <SiteFooter />
    </>
  );
}
