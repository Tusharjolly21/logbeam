import Link from "next/link";
import type { ReactNode } from "react";
import type { DocBlock, DocSection } from "@/lib/docs/guides";
import { CodeBlock } from "../code-block";
import { FeatureLinks } from "../features/feature-links";
import { Icon } from "../landing/icon";
import { SiteFooter } from "../landing/site-footer";
import { SiteHeader } from "../landing/site-header";
import { Rich } from "../rich-text";

function Block({ block }: { block: DocBlock }) {
  if (block.kind === "p")
    return (
      <p>
        <Rich text={block.text} />
      </p>
    );
  if (block.kind === "code") return <CodeBlock label={block.label} text={block.code} />;
  if (block.kind === "list")
    return (
      <ul className="space-y-2.5">
        {block.items.map((item) => (
          <li key={item} className="flex gap-3">
            <Icon name="check" width={16} height={16} className="mt-[0.3rem] shrink-0 text-accent" aria-hidden />
            <span>
              <Rich text={item} />
            </span>
          </li>
        ))}
      </ul>
    );
  return (
    <div className="tray overflow-x-auto">
      <table className="tray-body w-full min-w-[34rem] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs uppercase tracking-[0.06em] text-muted">
            {block.head.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {/* A static table: rows never move, and two rows may start with the same cell. */}
          {block.rows.map((row, r) => (
            <tr key={r} className="border-b border-line last:border-0">
              {row.map((cell, i) => (
                <td key={i} className={`px-4 py-3 align-top ${i === 0 ? "whitespace-nowrap font-mono text-[0.8rem] text-ink" : "text-muted"}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One titled part of a guide, with an anchor so the contents rail and other pages can link to it. */
export function DocSectionView({ section, step }: { section: DocSection; step?: number }) {
  return (
    <section id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-24">
      <h2 id={`${section.id}-title`} className="flex items-center gap-3 font-display text-2xl font-semibold tracking-[-0.02em]">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-1 text-ink">
          <Icon name={section.icon} width={17} height={17} aria-hidden />
        </span>
        {step !== undefined && <span className="text-muted">{step}.</span>}
        {section.title}
      </h2>
      <div className="mt-5 space-y-4 text-[0.975rem] leading-relaxed text-muted">
        {section.blocks.map((b, i) => (
          <Block key={i} block={b} />
        ))}
      </div>
    </section>
  );
}

const DEFAULT_CTA = { title: "Get your project key", body: "Start a free trial, add your site, and copy the tag with the key filled in." };

export interface Crumb {
  href: string;
  label: string;
}

/**
 * The frame of a docs page: the site's header and footer, breadcrumbs, a title block, an "On this page" rail
 * built from the sections, and the sections themselves. `aside` goes above the rail (other guides, say).
 */
export function DocsShell({
  crumbs,
  icon,
  title,
  lead,
  sections,
  intro,
  aside,
  numbered = 0,
  cta = DEFAULT_CTA,
}: {
  crumbs: readonly Crumb[];
  icon: ReactNode;
  title: string;
  lead: string;
  sections: readonly DocSection[];
  /** Shown between the title and the sections, full width. */
  intro?: ReactNode;
  aside?: ReactNode;
  /** How many of the first sections are numbered steps. */
  numbered?: number;
  /** The closing card's words. */
  cta?: { title: string; body: string };
}) {
  // The side rail holds `aside` and the contents; a page with neither (a hub) uses the full width.
  const rail = aside !== undefined || sections.length > 0;
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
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

        <header className="mt-8 max-w-3xl">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-surface-1 text-ink shadow-[var(--shadow-card)]">{icon}</span>
          <h1 className="mt-6 font-display text-[clamp(2.1rem,4.6vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.035em]">{title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            <Rich text={lead} />
          </p>
        </header>

        {intro}

        <div className={`mt-14 grid gap-12 ${rail ? "lg:grid-cols-[15rem_1fr]" : ""}`}>
          {rail && (
            <div className="hidden space-y-8 lg:sticky lg:top-24 lg:block lg:self-start">
              {aside}
              {sections.length > 0 && (
                <nav aria-label="On this page">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">On this page</p>
                  <ol className="mt-3 space-y-1 text-sm">
                    {sections.map((s) => (
                      <li key={s.id}>
                        <a href={`#${s.id}`} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-ink">
                          <Icon name={s.icon} width={15} height={15} className="shrink-0" aria-hidden />
                          {s.title}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}
            </div>
          )}

          <article className={`min-w-0 space-y-14 ${rail ? "max-w-3xl" : ""}`}>
            {sections.map((s, i) => (
              <DocSectionView key={s.id} section={s} step={i < numbered ? i + 1 : undefined} />
            ))}
            <section className="card flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
              <div>
                <h2 className="font-display text-lg font-semibold tracking-tight">{cta.title}</h2>
                <p className="mt-1 text-sm text-muted">{cta.body}</p>
              </div>
              <Link href="/signup" className="btn btn-primary h-10 shrink-0 rounded-full !px-5">
                Start free trial
              </Link>
            </section>
            <FeatureLinks />
          </article>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
