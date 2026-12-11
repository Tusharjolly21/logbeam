import Link from "next/link";
import { GLOSSARY_CATEGORIES, glossaryPath, relatedTerms, termsIn, type GlossaryTerm } from "@/lib/glossary/terms";
import { Icon } from "../landing/icon";
import { Rich } from "../rich-text";

/** The answer first, the way a search result quotes it, then the formula where the term is a number. */
export function DefinitionCard({ term }: { term: GlossaryTerm }) {
  return (
    <section aria-label="Definition" className="card mt-10 max-w-3xl p-6 sm:p-7">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
        <Icon name="note" width={14} height={14} aria-hidden />
        Definition
      </p>
      <p className="mt-3 text-[1.05rem] leading-relaxed text-ink">
        <Rich text={term.definition} />
      </p>
      {term.formula && (
        <div className="mt-5 rounded-[14px] border border-line bg-surface-2 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Formula</p>
          <p className="mt-1.5 break-words font-mono text-[0.85rem] text-ink">{term.formula}</p>
        </div>
      )}
    </section>
  );
}

/** Side rail on a term's page: the terms it points to. */
export function RelatedTerms({ term }: { term: GlossaryTerm }) {
  return (
    <nav aria-label="Related terms">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Related terms</p>
      <ul className="mt-3 space-y-1 text-sm">
        {relatedTerms(term).map((r) => (
          <li key={r.slug}>
            <Link href={glossaryPath(r)} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-ink">
              <Icon name={r.icon} width={15} height={15} className="shrink-0" aria-hidden />
              {r.term}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The hub's term list: one card per group, a row per term with its one-line answer. */
export function GlossaryIndex() {
  return (
    <div className="mt-12 grid gap-5 md:grid-cols-2 [&>*]:min-w-0">
      {GLOSSARY_CATEGORIES.map((c) => (
        <section key={c.id} aria-labelledby={`${c.id}-title`} className="card p-5 sm:p-6">
          <h2 id={`${c.id}-title`} className="flex items-center gap-3 font-display text-lg font-semibold tracking-tight">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-1 text-ink">
              <Icon name={c.icon} width={17} height={17} aria-hidden />
            </span>
            <span className="min-w-0">
              {c.title}
              <span className="block text-sm font-normal tracking-normal text-muted">{c.blurb}</span>
            </span>
          </h2>
          <ul className="mt-4 divide-y divide-line">
            {termsIn(c.id).map((t) => (
              <li key={t.slug}>
                <Link href={glossaryPath(t)} className="group flex items-center gap-3 py-3 text-sm">
                  <Icon name={t.icon} width={16} height={16} className="shrink-0 text-muted transition-colors group-hover:text-ink" aria-hidden />
                  <span className="min-w-0 flex-1 font-medium text-ink">{t.term}</span>
                  <Icon name="arrow" width={14} height={14} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
