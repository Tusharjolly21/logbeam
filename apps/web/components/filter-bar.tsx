import { filtersSummary } from "@/lib/dashboard/labels";
import type { SearchParams } from "@/lib/dashboard/href";
import { filtersToQuery, sameFilters, withFiltersHref } from "@/lib/segments/query";
import type { Segment } from "@/lib/segments/types";
import type { Filter, FilterDimension } from "@/lib/stats/filters";
import { AddFilter, type FilterSuggestion } from "./add-filter";
import { SegmentMenu } from "./segment-menu";

/** Saved segments to offer in the bar; left out where segments do not apply (such as a public share link). */
export interface FilterBarSegments {
  siteId: string;
  list: readonly Segment[];
  canEdit: boolean;
}

/**
 * The overview's filter controls in the page header: "Add filter" and saved segments. The active
 * filters themselves show under the header in FilterChips, with a clear way back.
 */
export function FilterBar({
  filters,
  basePath,
  params,
  suggestions = {},
  segments,
}: {
  filters: readonly Filter[];
  basePath: string;
  params: SearchParams;
  suggestions?: Partial<Record<FilterDimension, FilterSuggestion[]>>;
  segments?: FilterBarSegments;
}) {
  return (
    <>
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
    </>
  );
}
