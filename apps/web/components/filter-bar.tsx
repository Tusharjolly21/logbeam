import Link from "next/link";
import { negatedOp } from "@/lib/dashboard/add-filter";
import { filtersSummary, filterText, FILTER_OP_LABELS } from "@/lib/dashboard/labels";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { filtersToQuery, sameFilters, withFiltersHref } from "@/lib/segments/query";
import type { Segment } from "@/lib/segments/types";
import { filterKey, filterPatch, type Filter, type FilterDimension } from "@/lib/stats/filters";
import { AddFilter, type FilterSuggestion } from "./add-filter";
import { FilterIcon } from "./icons";
import { SegmentMenu } from "./segment-menu";

/** Saved segments to offer in the bar; left out where segments do not apply (such as a public share link). */
export interface FilterBarSegments {
  siteId: string;
  list: readonly Segment[];
  canEdit: boolean;
}

/**
 * Active report filters as chips, plus "Add filter". A chip's operator ("is", "contains"...) is a
 * link that flips it to its opposite, and its × removes it. They are plain links, so the bar works
 * without JavaScript and a filtered view can be bookmarked or shared. Saved segments apply a whole
 * set of filters at once.
 */
export function FilterBar({
  filters,
  basePath,
  params,
  note,
  suggestions = {},
  segments,
  className = "mb-5",
}: {
  /** Spacing around the bar; empty when it sits in a page header. */
  className?: string;
  filters: readonly Filter[];
  basePath: string;
  params: SearchParams;
  note?: string;
  suggestions?: Partial<Record<FilterDimension, FilterSuggestion[]>>;
  segments?: FilterBarSegments;
}) {
  const clearAll = Object.fromEntries(filters.map((f) => [filterKey(f), null]));
  return (
    <div role="group" aria-label="Filters" className={`flex flex-wrap items-center gap-2 text-sm ${className}`}>
      {filters.length > 0 && (
        <span className="flex items-center gap-1.5 text-muted">
          <FilterIcon width={14} height={14} aria-hidden />
          Filtered by
        </span>
      )}
      {filters.map((f) => {
        const { name, op, value } = filterText(f);
        const flipped = { ...f, op: negatedOp(f.op) };
        return (
          <span key={filterKey(f)} className="chip max-w-full gap-1.5">
            <span className="text-muted">{name}</span>
            <Link
              href={hrefWith(basePath, params, { [filterKey(f)]: null, ...filterPatch(flipped) })}
              scroll={false}
              className="rounded text-muted underline decoration-dotted underline-offset-2 hover:text-accent"
              title={`Switch to “${FILTER_OP_LABELS[flipped.op]}”`}
              aria-label={`Change ${name} ${op} ${value} to ${name} ${FILTER_OP_LABELS[flipped.op]} ${value}`}
            >
              {op}
            </Link>
            <span className="min-w-0 truncate font-medium">{value}</span>
            <Link
              href={hrefWith(basePath, params, { [filterKey(f)]: null })}
              scroll={false}
              className="-mr-1 rounded-full px-1 text-muted hover:text-ink"
              aria-label={`Remove filter: ${name} ${op} ${value}`}
            >
              <span aria-hidden>×</span>
            </Link>
          </span>
        );
      })}
      <AddFilter basePath={basePath} params={params} suggestions={suggestions} />
      {segments && (
        <SegmentMenu
          siteId={segments.siteId}
          canEdit={segments.canEdit}
          filtersQuery={filters.length > 0 ? filtersToQuery(filters) : null}
          segments={segments.list.map((s) => ({
            id: s.id,
            name: s.name,
            summary: filtersSummary(s.filters),
            href: withFiltersHref(basePath, params, s.filters),
            active: sameFilters(s.filters, filters),
          }))}
        />
      )}
      {filters.length > 1 && (
        <Link href={hrefWith(basePath, params, clearAll)} scroll={false} className="text-xs font-medium text-accent hover:underline">
          Clear all
        </Link>
      )}
      {note && filters.length > 0 && <span className="basis-full text-xs text-muted">{note}</span>}
    </div>
  );
}
