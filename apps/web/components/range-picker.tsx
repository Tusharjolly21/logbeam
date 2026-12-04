import Link from "next/link";
import { formatDay, PRESETS, type DateRange } from "@/lib/range";

/** `basePath` is the page the links stay on, e.g. /dashboard/<siteId>. */
export function RangePicker({ range, basePath }: { range: DateRange; basePath: string }) {
  const lastDay = new Date(range.end.getTime() - 86_400_000);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label="Date range" className="flex flex-wrap rounded-lg border border-line bg-surface-1 p-0.5 text-sm">
        {PRESETS.map((p) => {
          const active = range.preset === p.value;
          return (
            <Link
              key={p.value}
              href={`${basePath}?range=${p.value}`}
              aria-current={active ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 ${active ? "bg-accent text-white" : "text-muted hover:text-ink"}`}
            >
              {p.label}
            </Link>
          );
        })}
      </nav>
      <form action={basePath} method="get" className="flex w-full items-center gap-1.5 text-sm sm:w-auto">
        <input type="hidden" name="range" value="custom" />
        <input
          type="date"
          name="from"
          aria-label="From"
          defaultValue={formatDay(range.start)}
          className="min-w-0 flex-1 rounded-md border border-line bg-surface-1 px-2 py-1.5 sm:flex-none"
        />
        <span className="text-muted">to</span>
        <input
          type="date"
          name="to"
          aria-label="To"
          defaultValue={formatDay(lastDay)}
          className="min-w-0 flex-1 rounded-md border border-line bg-surface-1 px-2 py-1.5 sm:flex-none"
        />
        <button
          type="submit"
          className={`rounded-md border px-3 py-1.5 ${range.preset === "custom" ? "border-accent text-accent" : "border-line text-muted hover:text-ink"}`}
        >
          Apply
        </button>
      </form>
    </div>
  );
}
