import Link from "next/link";
import { formatLegalDate } from "@/lib/legal/content";
import { ROW_KEYS, ROW_LABELS, type Competitor, type RowKey } from "@/lib/compare/competitors";
import { alternativeTitle } from "@/lib/compare/seo";
import type { IconName } from "@/lib/marketing/content";
import { BrandMark } from "../brand-chip";
import { FeatureLinks } from "../features/feature-links";
import { Icon } from "../landing/icon";
import { Rich } from "../rich-text";
import { SiteFooter } from "../landing/site-footer";
import { SiteHeader } from "../landing/site-header";
import { LogoMark } from "../logo";
import { LAUNCH } from "@/lib/marketing/launch";

const ROW_ICON: Record<RowKey, IconName> = {
  price: "card",
  trial: "clock",
  cookies: "ban",
  script: "code",
  funnels: "funnel",
  revenue: "coin",
  ai: "assistant",
  crawlers: "bot",
  hosting: "server",
};

function Tile({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-surface-1 text-ink shadow-[var(--shadow-card)]">{children}</span>;
}

/** A titled list in a card: what each product does better. */
function Points({ icon, title, items }: { icon: React.ReactNode; title: string; items: readonly string[] }) {
  return (
    <section className="card p-6 sm:p-7">
      <h2 className="flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight">
        {icon}
        {title}
      </h2>
      <ul className="mt-5 space-y-3 text-[0.95rem] leading-relaxed text-muted">
        {items.map((item) => (
          <li key={item} className="flex gap-3">
            <Icon name="check" width={16} height={16} className="mt-[0.3rem] shrink-0 text-accent" aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "LogBeam vs X": the table, where each one is stronger, how to switch, and where the facts came from. */
export function ComparePage({ c, ours, title }: { c: Competitor; ours: Record<RowKey, string>; title: string }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
            <li>
              <Link href="/" className="transition-colors hover:text-ink">
                LogBeam
              </Link>
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Icon name="arrow" width={12} height={12} aria-hidden />
              <Link href="/compare" className="transition-colors hover:text-ink">
                Compare
              </Link>
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Icon name="arrow" width={12} height={12} aria-hidden />
              <span aria-current="page" className="text-ink">
                {c.name}
              </span>
            </li>
          </ol>
        </nav>

        <header className="mt-8 max-w-3xl">
          <div className="flex items-center gap-3">
            <Tile>
              <LogoMark height="16px" />
            </Tile>
            <span className="text-sm text-muted">vs</span>
            <Tile>
              <BrandMark id={c.mark} size={24} />
            </Tile>
          </div>
          <p className="mt-6 text-sm font-medium text-muted">{alternativeTitle(c)}</p>
          <h1 className="mt-2 font-display text-[clamp(2.1rem,4.6vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.035em]">{title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">{c.lead}</p>
        </header>

        <div className="tray mt-12 overflow-x-auto">
          <table className="tray-body w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">
              {title}, feature by feature
            </caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="w-[24%] px-5 py-4 text-xs font-semibold uppercase tracking-[0.06em] text-muted">
                  <span className="sr-only">Feature</span>
                </th>
                <th scope="col" className="w-[38%] px-5 py-4">
                  <span className="inline-flex items-center gap-2 font-semibold text-ink">
                    <LogoMark height="11px" />
                    LogBeam
                  </span>
                </th>
                <th scope="col" className="w-[38%] px-5 py-4">
                  <span className="inline-flex items-center gap-2 font-semibold text-ink">
                    <BrandMark id={c.mark} size={15} />
                    {c.name}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {ROW_KEYS.map((k) => (
                <tr key={k} className="border-b border-line align-top last:border-0">
                  <th scope="row" className="px-5 py-4 font-medium text-ink">
                    <span className="inline-flex items-center gap-2.5">
                      <Icon name={ROW_ICON[k]} width={15} height={15} className="shrink-0 text-muted" aria-hidden />
                      {ROW_LABELS[k]}
                    </span>
                  </th>
                  <td className="px-5 py-4 leading-relaxed text-ink">{ours[k]}</td>
                  <td className="px-5 py-4 leading-relaxed text-muted">{c.them[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <Points icon={<LogoMark height="13px" />} title={`Why people pick LogBeam`} items={c.ourStrengths} />
          <Points icon={<BrandMark id={c.mark} size={18} />} title={`Where ${c.name} may suit you better`} items={c.theirStrengths} />
        </div>

        <section className="card mt-4 flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="max-w-2xl">
            <h2 className="flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight">
              <Icon name="arrow" width={17} height={17} aria-hidden />
              Switching from {c.name}
            </h2>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-muted">
              <Rich text={c.switching} />
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Link href="/docs" className="btn h-10 rounded-full !px-5">
              Install guides
            </Link>
            <Link href={LAUNCH.href} className="btn btn-primary h-10 rounded-full !px-5">
              {LAUNCH.label}
            </Link>
          </div>
        </section>

        <FeatureLinks title="See each LogBeam feature" className="mt-12" />

        <footer className="mt-12 max-w-3xl text-sm leading-relaxed text-muted">
          <h2 className="flex items-center gap-2 font-semibold text-ink">
            <Icon name="file" width={15} height={15} aria-hidden />
            Sources
          </h2>
          <p className="mt-2">
            What this page says about {c.name} comes from its own pages, read on <time dateTime={c.checked}>{formatLegalDate(c.checked)}</time>. &ldquo;Not stated&rdquo; means those pages don&apos;t say. Prices and features change, so check
            them before you decide. {c.name} is a trademark of its owner.
          </p>
          <ul className="mt-3 space-y-1.5">
            {c.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} rel="noopener nofollow" className="inline-flex items-center gap-1.5 text-accent underline-offset-4 hover:underline">
                  {s.label}
                  <Icon name="external" width={12} height={12} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </footer>
      </main>
      <SiteFooter />
    </>
  );
}
