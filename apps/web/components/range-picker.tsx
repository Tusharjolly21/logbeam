import Link from "next/link";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { formatDay, PRESETS, type DateRange } from "@/lib/range";

const RANGE_KEYS = new Set(["range", "from", "to"]);

/**
 * `basePath` is the page the links stay on, e.g. /dashboard/<siteId>. Other `params`
 * (selected tabs, drill-downs) are kept when the range changes.
 */
export function RangePicker({ range, basePath, params = {} }: { range: DateRange; basePath: string; params?: SearchParams }) {
  const kept = Object.entries(params).filter(([k, v]) => !RANGE_KEYS.has(k) && v);
  const lastDay = new Date(range.end.getTime() - 86_400_000);
  const custom = range.preset === "custom";
  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      <nav aria-label="Date range" className="segmented max-w-full overflow-x-auto !flex-nowrap [scrollbar-width:none]">
        {PRESETS.map((p) => (
          <Link
            key={p.value}
            href={hrefWith(basePath, params, { range: p.value, from: null, to: null })}
            aria-current={range.preset === p.value ? "page" : undefined}
            className="whitespace-nowrap"
          >
            {p.label}
          </Link>
        ))}
      </nav>
      <form action={basePath} method="get" className="flex w-full items-center gap-1.5 text-sm sm:w-auto">
        <input type="hidden" name="range" value="custom" />
        {kept.map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <input type="date" name="from" aria-label="From" defaultValue={formatDay(range.start)} className="field !w-auto min-w-0 flex-1 !px-2 !py-1.5 !text-[0.8125rem] sm:flex-none sm:!px-3 sm:!text-sm" />
        <span className="text-muted">to</span>
        <input type="date" name="to" aria-label="To" defaultValue={formatDay(lastDay)} className="field !w-auto min-w-0 flex-1 !px-2 !py-1.5 !text-[0.8125rem] sm:flex-none sm:!px-3 sm:!text-sm" />
        <button type="submit" className={`btn btn-sm ${custom ? "!border-accent !text-accent" : ""}`}>
          Apply
        </button>
      </form>
    </div>
  );
}
