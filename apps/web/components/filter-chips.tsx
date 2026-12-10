import Link from "next/link";
import { negatedOp } from "@/lib/dashboard/add-filter";
import { filterText, FILTER_OP_LABELS } from "@/lib/dashboard/labels";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { filterKey, filterPatch, isContains, isDimensionFilter, VISITOR, type Filter } from "@/lib/stats/filters";
import { NewPersonIcon, ReturnIcon } from "./icons";
import { ActiveFilters, type ActiveFilter } from "./active-filters";
import { dimensionMark } from "./dimension-mark";

/** The link that clears every report filter and keeps the rest of the view (range, open tabs). */
export function clearFiltersHref(filters: readonly Filter[], basePath: string, params: SearchParams): string {
  return hrefWith(basePath, params, Object.fromEntries(filters.map((f) => [filterKey(f), null])));
}

/**
 * Report filters as chips for ActiveFilters: the site's logo or flag, then "Source is google.com".
 * The operator is a link that flips it ("is" to "is not"); the × removes the filter. All plain
 * links, so a filtered view works without JavaScript and can be bookmarked or shared.
 */
export function filterChips(filters: readonly Filter[], basePath: string, params: SearchParams, { remote }: { remote: boolean }): ActiveFilter[] {
  return filters.map((f) => {
    const { name, op, value } = filterText(f);
    const flipped = { ...f, op: negatedOp(f.op) };
    // Only an exact value names one thing with a logo; "contains" text does not.
    const mark =
      f.dimension === VISITOR ? (
        f.value === "returning" ? <ReturnIcon className="shrink-0 text-muted" /> : <NewPersonIcon className="shrink-0 text-muted" />
      ) : isDimensionFilter(f) && !isContains(f.op) ? (
        dimensionMark(f.dimension, f.value, { remote })
      ) : null;
    return {
      key: filterKey(f),
      name,
      value,
      mark,
      op: (
        <Link
          href={hrefWith(basePath, params, { [filterKey(f)]: null, ...filterPatch(flipped) })}
          scroll={false}
          className="shrink-0 rounded text-muted underline decoration-dotted underline-offset-2 hover:text-accent"
          title={`Switch to “${FILTER_OP_LABELS[flipped.op]}”`}
          aria-label={`Change ${name} ${op} ${value} to ${name} ${FILTER_OP_LABELS[flipped.op]} ${value}`}
        >
          {op}
        </Link>
      ),
      removeHref: hrefWith(basePath, params, { [filterKey(f)]: null }),
      removeLabel: `Remove filter: ${name} ${op} ${value}`,
    };
  });
}

/** The overview's active filters under the page header; nothing while unfiltered. */
export function FilterChips({ filters, basePath, params, note, remote }: { filters: readonly Filter[]; basePath: string; params: SearchParams; note?: string; remote: boolean }) {
  return (
    <ActiveFilters
      label="Filtered by"
      items={filterChips(filters, basePath, params, { remote })}
      clearHref={clearFiltersHref(filters, basePath, params)}
      clearLabel={filters.length > 1 ? "Clear all" : "Clear filter"}
      note={note}
    />
  );
}
