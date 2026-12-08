import Link from "next/link";
import { Fragment } from "react";
import { formatLegalDate, LEGAL_DOCS, LEGAL_UPDATED, parseInline, type LegalBlock, type LegalDoc } from "@/lib/legal/content";
import { Icon } from "../landing/icon";
import { SiteFooter } from "../landing/site-footer";
import { SiteHeader } from "../landing/site-header";

const DOC_ICON = { "/privacy": "shield", "/terms": "file" } as const;

/** Text with the inline marks lib/legal allows (bold, code, links). */
function Rich({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((r, i) => {
        if (r.kind === "bold") return <strong key={i} className="font-semibold text-ink">{r.text}</strong>;
        if (r.kind === "code") return <code key={i} className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-ink">{r.text}</code>;
        if (r.kind === "link")
          return (
            <Link key={i} href={r.href} className="font-medium text-accent underline-offset-4 hover:underline">
              {r.text}
            </Link>
          );
        return <Fragment key={i}>{r.text}</Fragment>;
      })}
    </>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (block.kind === "p")
    return (
      <p>
        <Rich text={block.text} />
      </p>
    );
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
          {block.rows.map((row) => (
            <tr key={row[0]} className="border-b border-line last:border-0">
              {row.map((cell, i) => (
                <td key={i} className={`px-4 py-3 align-top ${i === 0 ? "font-medium text-ink" : "text-muted"}`}>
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

/** The Privacy Policy or the Terms: header, the short version, a contents rail and the full text. */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-6xl px-4 pb-24 pt-12 sm:px-6 sm:pt-16">
        <nav aria-label="Legal documents" className="flex flex-wrap gap-2">
          {LEGAL_DOCS.map((d) => {
            const active = d.path === doc.path;
            return (
              <Link
                key={d.path}
                href={d.path}
                aria-current={active ? "page" : undefined}
                className={`inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${
                  active ? "border-ink bg-ink text-surface-1" : "border-line text-muted hover:text-ink"
                }`}
              >
                <Icon name={DOC_ICON[d.path]} width={15} height={15} aria-hidden />
                {d.title}
              </Link>
            );
          })}
        </nav>

        <header className="mt-10 max-w-3xl">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-surface-1 text-ink shadow-[var(--shadow-card)]">
            <Icon name={DOC_ICON[doc.path]} width={22} height={22} aria-hidden />
          </span>
          <h1 className="mt-6 font-display text-[clamp(2.25rem,5vw,3.5rem)] font-semibold leading-[1.04] tracking-[-0.035em]">{doc.title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">{doc.lead}</p>
          <p className="mt-5 inline-flex items-center gap-2 text-sm text-muted">
            <Icon name="calendar" width={15} height={15} aria-hidden />
            Last updated <time dateTime={LEGAL_UPDATED}>{formatLegalDate(LEGAL_UPDATED)}</time>
          </p>
        </header>

        <section aria-labelledby="short-version" className="card mt-10 p-6 sm:p-8">
          <h2 id="short-version" className="inline-flex items-center gap-2 text-sm font-semibold text-accent">
            <Icon name="sparkle" width={16} height={16} aria-hidden />
            The short version
          </h2>
          <ul className="mt-5 grid gap-5 sm:grid-cols-2">
            {doc.summary.map((s) => (
              <li key={s.text} className="flex gap-3.5">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-ink">
                  <Icon name={s.icon} width={17} height={17} aria-hidden />
                </span>
                <span className="pt-1.5 text-[0.95rem] leading-relaxed text-muted">
                  <Rich text={s.text} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-14 grid gap-12 lg:grid-cols-[15rem_1fr]">
          <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">On this page</p>
            <ol className="mt-3 space-y-1 text-sm">
              {doc.sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-ink">
                    <Icon name={s.icon} width={15} height={15} className="shrink-0" aria-hidden />
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="max-w-3xl space-y-14">
            {doc.sections.map((s) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-24">
                <h2 id={`${s.id}-title`} className="flex items-center gap-3 font-display text-2xl font-semibold tracking-[-0.02em]">
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-1 text-ink">
                    <Icon name={s.icon} width={17} height={17} aria-hidden />
                  </span>
                  {s.title}
                </h2>
                <div className="mt-5 space-y-4 text-[0.975rem] leading-relaxed text-muted">
                  {s.blocks.map((b, i) => (
                    <Block key={i} block={b} />
                  ))}
                </div>
              </section>
            ))}
          </article>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
