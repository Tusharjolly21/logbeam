"use client";

import { createRef, useMemo, useState, type FocusEvent, type PointerEvent, type RefObject } from "react";
import { ChartTip, TipRow } from "@/components/chart-tip";
import { cellStrength, dayLabel, weekSpan, type RetentionCell, type RetentionView } from "@/lib/dashboard/retention";
import { formatCount, formatRate } from "@/lib/format";

interface Active {
  row: number;
  cell: RetentionCell;
  /** Centre of the cell across its row, 0-1, for the tip. */
  at: number;
}

/**
 * The weekly retention grid: one row per week of new visitors, one column per week after it, each cell the share
 * that came back that week, shaded against the highest share on screen. Hover, tap or focus a cell (Tab, then the
 * cells are buttons) for a card that says it in words.
 */
export function RetentionGrid({ view }: { view: RetentionView }) {
  const rowRefs = useMemo<RefObject<HTMLTableRowElement | null>[]>(() => view.rows.map(() => createRef<HTMLTableRowElement>()), [view.rows]);
  const [active, setActive] = useState<Active | null>(null);

  const show = (row: number, cell: RetentionCell) => (e: PointerEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    const tr = rowRefs[row]?.current;
    if (!tr) return;
    const box = tr.getBoundingClientRect();
    const own = e.currentTarget.getBoundingClientRect();
    setActive({ row, cell, at: box.width ? (own.left + own.width / 2 - box.left) / box.width : 0.5 });
  };
  const hide = (e: PointerEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    if ("pointerType" in e && e.pointerType !== "mouse") return;
    setActive(null);
  };

  const cohort = active ? view.rows[active.row]! : null;
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1" onPointerLeave={() => setActive(null)}>
      <table className="w-full min-w-[640px] border-separate border-spacing-[3px] text-xs">
        <thead>
          <tr className="text-muted">
            <th className="pb-1 pr-2 text-left font-medium">Week of</th>
            <th className="w-20 pb-1 pr-2 text-right font-medium" title="Visitors whose first visit ever was that week">
              New
            </th>
            {Array.from({ length: view.columns }, (_, k) => (
              <th key={k} className="pb-1 text-center font-medium" title={`${k + 1} ${k === 0 ? "week" : "weeks"} after their first`}>
                {k === 0 ? "Week 1" : k + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.rows.map((row, i) => (
            <tr key={row.week} ref={rowRefs[i]}>
              <th scope="row" className="whitespace-nowrap pr-2 text-left font-medium text-ink">
                {dayLabel(row.week)}
              </th>
              <td className="tabular pr-2 text-right text-muted">{formatCount(row.visitors)}</td>
              {Array.from({ length: view.columns }, (_, k) => {
                const cell = row.cells[k];
                if (!cell) return <td key={k} aria-hidden />;
                const strength = cellStrength(cell.rate, view.maxRate);
                const on = active?.row === i && active.cell.k === cell.k;
                return (
                  <td key={k} className="p-0">
                    <button
                      type="button"
                      onPointerEnter={show(i, cell)}
                      onPointerDown={show(i, cell)}
                      onPointerLeave={hide}
                      onFocus={show(i, cell)}
                      onBlur={() => setActive(null)}
                      aria-label={`${weekSpan(cell.week)}: ${formatCount(cell.returned)} of ${formatCount(row.visitors)} new visitors from the week of ${dayLabel(row.week)} came back${cell.inProgress ? " so far" : ""}`}
                      className={`tabular flex h-8 w-full min-w-11 items-center justify-center rounded-[6px] transition-[box-shadow,transform] duration-150 ${on ? "ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface-1)]" : ""} ${cell.inProgress ? "border border-dashed border-line-strong" : ""}`}
                      style={{
                        background: strength === 0 ? "var(--grid)" : `color-mix(in srgb, var(--accent) ${Math.round(strength * 100)}%, transparent)`,
                        color: strength > 0.6 ? "white" : undefined,
                      }}
                    >
                      {cell.rate === null ? "–" : formatRate(cell.rate)}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="pt-1 pr-2 text-left font-medium text-muted" title="All rows together, weighted by how many new visitors each had">
              Average
            </th>
            <td className="tabular pt-1 pr-2 text-right text-muted">{formatCount(view.newVisitors)}</td>
            {view.average.map((r, k) => (
              <td key={k} className="tabular pt-1 text-center font-medium text-ink">
                {formatRate(r)}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      <ChartTip anchor={active ? rowRefs[active.row]! : rowRefs[0]!} at={active?.at ?? null}>
        {active && cohort && (
          <>
            <div className="font-medium text-ink">
              {weekSpan(active.cell.week)}
              {active.cell.inProgress && <span className="font-normal text-muted"> · so far</span>}
            </div>
            <TipRow label={`New in week of ${dayLabel(cohort.week)}`} value={formatCount(cohort.visitors)} />
            <TipRow label="Came back this week" value={formatCount(active.cell.returned)} strong />
            <TipRow label={`Share, ${active.cell.k} ${active.cell.k === 1 ? "week" : "weeks"} later`} value={formatRate(active.cell.rate)} />
          </>
        )}
      </ChartTip>
    </div>
  );
}
