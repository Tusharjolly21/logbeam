import { CalendarIcon, CheckIcon, ChevronDownIcon } from "./icons";
import { Menu } from "./menu";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { PRESETS, rangeDays, type DateRange } from "@/lib/range";
import { rangeLabel } from "@/lib/range-label";

const RANGE_KEYS = new Set(["range", "from", "to"]);

/**
 * The page's date range as one button: it opens a list of presets and two day fields for a custom
 * range. `basePath` is the page the links stay on; other `params` (tabs, filters) are kept.
 * Works without JavaScript: the presets are links and the custom range is a GET form.
 */
export function RangeMenu({ range, basePath, params = {} }: { range: DateRange; basePath: string; params?: SearchParams }) {
  const kept = Object.entries(params).filter(([k, v]) => !RANGE_KEYS.has(k) && v);
  const days = rangeDays(range);
  return (
    <Menu
      label="Date range"
      summaryClassName="btn h-9 gap-2 !px-3"
      summary={
        <>
          <CalendarIcon className="text-muted" />
          <span className="tabular">{rangeLabel(range)}</span>
          <ChevronDownIcon width={14} height={14} className="text-muted transition-transform duration-200 group-open:rotate-180" />
        </>
      }
      panelClassName="right-0 mt-2 w-64 card p-1.5 !shadow-[var(--shadow-pop)]"
    >
      <ul>
        {PRESETS.map((p) => (
          <li key={p.value}>
            <a href={hrefWith(basePath, params, { range: p.value, from: null, to: null })} aria-current={p.value === range.preset ? "true" : undefined} className="menu-item">
              <span className="flex-1">{p.label}</span>
              {p.value === range.preset && <CheckIcon className="text-ink" />}
            </a>
          </li>
        ))}
      </ul>
      <form action={basePath} method="get" className="mt-1.5 border-t border-line px-1.5 pb-1 pt-2.5">
        <p className="mb-2 px-1 text-xs font-medium text-muted">Custom range</p>
        <input type="hidden" name="range" value="custom" />
        {kept.map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <div className="grid grid-cols-2 gap-1.5">
          <input type="date" name="from" aria-label="From" defaultValue={days.first} className="field !px-2 !py-1.5 !text-[0.8125rem]" />
          <input type="date" name="to" aria-label="To" defaultValue={days.last} className="field !px-2 !py-1.5 !text-[0.8125rem]" />
        </div>
        <button type="submit" className="btn btn-sm mt-2 w-full">
          Apply
        </button>
      </form>
    </Menu>
  );
}
