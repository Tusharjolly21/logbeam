import Link from "next/link";
import type { ReactNode } from "react";
import { comparePath, compareTitle, COMPETITORS } from "@/lib/compare/competitors";
import { feature, featurePath, type FeaturePage, type FeatureVisual } from "@/lib/features/pages";
import { featureCrumbs } from "@/lib/features/seo";
import { BrandChip, BrandMark } from "../brand-chip";
import { DocSectionView } from "../docs/docs-page";
import { IconTile } from "../icon-tile";
import { Faq } from "../landing/faq";
import { AiReferralVisual, AskAiVisual, CrawlerVisual, FunnelVisual, PrivacyVisual, RealtimeVisual, RevenueVisual } from "../landing/feature-visuals";
import { Icon } from "../landing/icon";
import { ClosingCta, SiteFooter } from "../landing/site-footer";
import { SiteHeader } from "../landing/site-header";
import { LAUNCH } from "@/lib/marketing/launch";

const VISUALS: Record<FeatureVisual, () => ReactNode> = {
  realtime: () => <RealtimeVisual />,
  revenue: () => <RevenueVisual />,
  funnel: () => <FunnelVisual />,
  crawler: () => <CrawlerVisual />,
  "ask-ai": () => <AskAiVisual />,
  privacy: () => <PrivacyVisual />,
  "ai-referrals": () => <AiReferralVisual />,
};

export function Breadcrumbs({ crumbs }: { crumbs: readonly { href: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
        {crumbs.map((c, i) => (
          <li key={c.href} className="inline-flex items-center gap-1.5">
            {i > 0 && <Icon name="arrow" width={12} height={12} aria-hidden />}
            {i < crumbs.length - 1 ? (
              <Link href={c.href} className="transition-colors hover:text-ink">
                {c.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink">
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** A card that links to a feature page, for the hub and the "Related" row. */
export function FeatureCard({ f, heading = "h3" }: { f: FeaturePage; heading?: "h2" | "h3" }) {
  const H = heading;
  return (
    <Link href={featurePath(f)} className="card group flex h-full flex-col p-6 transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong">
      <span className="flex items-center gap-2.5">
        <IconTile tone={f.tone} size="sm">
          <Icon name={f.icon} />
        </IconTile>
        <span className="text-[0.8125rem] font-medium text-muted">{f.eyebrow}</span>
      </span>
      <H className="mt-4 font-display text-lg font-semibold tracking-tight text-ink">{f.title}</H>
      <span className="mt-2 flex-1 text-sm leading-relaxed text-muted">{f.description}</span>
      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-accent">
        Learn more
        <Icon name="arrow" width={14} height={14} aria-hidden className="transition-transform duration-300 group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

/**
 * /features/<slug>: the title and a live demo of the feature side by side, three points, how it works, the
 * questions people search for, then links on to related features, comparisons and docs.
 */
export function FeaturePageView({ f, trialDays }: { f: FeaturePage; trialDays: number }) {
  const related = f.related.map(feature).filter((r): r is FeaturePage => r !== undefined);
  return (
    <>
      <SiteHeader />
      <main id="main">
        <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14">
          <Breadcrumbs crumbs={featureCrumbs(f)} />

          <div className="mt-8 grid items-center gap-10 lg:grid-cols-[1.1fr_1fr] [&>*]:min-w-0">
            <header>
              <span className="flex items-center gap-2.5">
                <IconTile tone={f.tone}>
                  <Icon name={f.icon} />
                </IconTile>
                <span className="text-sm font-medium text-muted">{f.eyebrow}</span>
              </span>
              <h1 className="mt-6 font-display text-[clamp(2.1rem,4.6vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.035em]">{f.title}</h1>
              <p className="mt-4 text-lg leading-relaxed text-muted">{f.lead}</p>
              {f.logos && (
                <div className="mt-5 flex flex-wrap gap-1.5">
                  {f.logos.map((l) => (
                    <BrandChip key={l.label} id={l.id} label={l.label} />
                  ))}
                </div>
              )}
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href={LAUNCH.href} className="btn btn-primary h-11 rounded-full !px-6">
                  {LAUNCH.label}
                </Link>
                <Link href="/docs" className="btn h-11 rounded-full !px-6">
                  <Icon name="code" width={15} height={15} aria-hidden />
                  How to install
                </Link>
              </div>
            </header>
            <div className="card p-6 sm:p-7" aria-label={`${f.name}: a live example with sample data`} role="img">
              <div className="flex items-center gap-2.5">
                <IconTile tone={f.tone} size="sm">
                  <Icon name={f.icon} />
                </IconTile>
                <p className="text-[0.8125rem] font-medium text-muted">{f.name}</p>
                <span className="ml-auto text-xs text-muted">Sample data</span>
              </div>
              {VISUALS[f.visual]()}
            </div>
          </div>

          <ul className="mt-16 grid gap-4 md:grid-cols-3">
            {f.points.map((p) => (
              <li key={p.title} className="flex items-start gap-3.5 rounded-[18px] border border-line bg-surface-1 p-5">
                <IconTile>
                  <Icon name={p.icon} />
                </IconTile>
                <div className="min-w-0">
                  <h2 className="font-medium">{p.title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>

          <article className="mx-auto mt-20 max-w-3xl space-y-14">
            {f.sections.map((s) => (
              <DocSectionView key={s.id} section={s} />
            ))}
          </article>

          <section aria-labelledby="faq-title" className="mt-24">
            <h2 id="faq-title" className="text-center font-display text-[clamp(1.6rem,3.4vw,2.25rem)] font-semibold tracking-[-0.03em]">
              Questions
            </h2>
            <Faq items={f.faq} className="mt-8" />
          </section>

          <section aria-labelledby="more-title" className="mt-24">
            <h2 id="more-title" className="font-display text-2xl font-semibold tracking-[-0.02em]">
              More from LogBeam
            </h2>
            <ul className="mt-6 grid gap-4 md:grid-cols-3">
              {related.map((r) => (
                <li key={r.slug}>
                  <FeatureCard f={r} />
                </li>
              ))}
            </ul>
            <ul className="mt-6 flex flex-wrap gap-2 text-sm">
              {COMPETITORS.map((c) => (
                <li key={c.slug}>
                  <Link href={comparePath(c)} className="chip !h-9 !gap-2 !px-3.5 transition-colors hover:!text-ink">
                    <BrandMark id={c.mark} size={15} />
                    {compareTitle(c)}
                  </Link>
                </li>
              ))}
              {f.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="chip !h-9 !gap-2 !px-3.5 transition-colors hover:!text-ink">
                    <Icon name={href.startsWith("/tools") ? "link" : href.startsWith("/privacy") ? "shield" : "file"} width={14} height={14} aria-hidden />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <ClosingCta trialDays={trialDays} />
      </main>
      <SiteFooter />
    </>
  );
}
