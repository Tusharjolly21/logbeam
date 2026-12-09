import Link from "next/link";
import type { ReactNode } from "react";
import { EscapeTo } from "./escape-to";
import { CloseIcon, FilterIcon } from "./icons";

/** One thing a view is narrowed to, such as "Source is news.ycombinator.com". */
export interface ActiveFilter {
  /** Stable React key, such as the query parameter. */
  key: string;
  /** What is filtered: "Source", "Provider", "Completed goal". */
  name: string;
  /** The operator between name and value; a plain "is" when left out. */
  op?: ReactNode;
  value: ReactNode;
  /** A logo, favicon or flag before the name. */
  mark?: ReactNode;
  /** The same view without this filter. */
  removeHref: string;
  /** Screen reader name of the × link, such as "Remove filter: Source is google.com". */
  removeLabel: string;
}

/**
 * The way back after a click narrowed a view: a strip under the page header that names every
 * filter on a chip with its own ×, plus "Clear" to get the whole view back. Escape clears too, and
 * since filters live in the URL, the browser's Back button steps back one click at a time.
 * Renders nothing while nothing is filtered.
 */
export function ActiveFilters({
  items,
  clearHref,
  clearLabel = "Clear",
  note,
  label = "Showing only",
  className = "mb-5",
}: {
  items: readonly ActiveFilter[];
  /** The view with every filter here removed. */
  clearHref: string;
  clearLabel?: string;
  /** A line under the chips, such as what the filters do not apply to. */
  note?: ReactNode;
  label?: string;
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <div role="group" aria-label="Active filters" className={`filter-strip ${className}`}>
      <span className="filter-strip-label">
        <FilterIcon aria-hidden />
        {label}
      </span>
      {items.map((f) => (
        <span key={f.key} className="filter-chip">
          {f.mark && <span className="filter-chip-mark">{f.mark}</span>}
          <span className="shrink-0 text-muted">{f.name}</span>
          {f.op ?? <span className="shrink-0 text-muted">is</span>}
          <span className="min-w-0 truncate font-medium">{f.value}</span>
          <Link href={f.removeHref} scroll={false} className="filter-chip-x" aria-label={f.removeLabel} title="Remove">
            <CloseIcon aria-hidden />
          </Link>
        </span>
      ))}
      <Link href={clearHref} scroll={false} className="filter-strip-clear" title="Show everything again">
        {clearLabel}
        <kbd aria-label="or press Escape">Esc</kbd>
      </Link>
      {note && <p className="basis-full px-0.5 pb-0.5 text-xs text-muted">{note}</p>}
      <EscapeTo layer="view" href={clearHref} />
    </div>
  );
}
