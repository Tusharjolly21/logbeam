import Link from "next/link";
import { filterText } from "@/lib/dashboard/labels";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { filterParam, type Filter } from "@/lib/stats/filters";
import { FilterIcon } from "./icons";

/**
 * Active report filters as removable chips. Every chip and "Clear" is a plain link, so the bar
 * works without JavaScript and the filtered view can be bookmarked or shared.
 */
export function FilterBar({ filters, basePath, params, note }: { filters: readonly Filter[]; basePath: string; params: SearchParams; note?: string }) {
  if (filters.length === 0) return null;
  const clearAll = Object.fromEntries(filters.map((f) => [filterParam(f.dimension), null]));
  return (
    <div role="group" aria-label="Filters" className="mb-5 flex flex-wrap items-center gap-2 text-sm">
      <span className="flex items-center gap-1.5 text-muted">
        <FilterIcon width={14} height={14} aria-hidden />
        Filtered by
      </span>
      {filters.map((f) => {
        const { name, value } = filterText(f);
        return (
          <Link
            key={f.dimension}
            href={hrefWith(basePath, params, { [filterParam(f.dimension)]: null })}
            scroll={false}
            className="chip group max-w-full gap-1.5 hover:border-line-strong"
            aria-label={`Remove filter: ${name} is ${value}`}
          >
            <span className="text-muted">{name} is</span>
            <span className="min-w-0 truncate font-medium">{value}</span>
            <span aria-hidden className="text-muted group-hover:text-ink">
              ×
            </span>
          </Link>
        );
      })}
      {filters.length > 1 && (
        <Link href={hrefWith(basePath, params, clearAll)} scroll={false} className="text-xs font-medium text-accent hover:underline">
          Clear all
        </Link>
      )}
      {note && <span className="basis-full text-xs text-muted">{note}</span>}
    </div>
  );
}
