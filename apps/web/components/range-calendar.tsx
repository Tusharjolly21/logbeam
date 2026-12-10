"use client";

import { useState } from "react";
import { inPicked, monthGrid, monthTitle, pickDay, pickedLabel, shiftMonth, type Picking } from "@/lib/calendar";
import { ArrowLeftIcon, ArrowRightIcon } from "./icons";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/**
 * The custom range in the date menu: a month calendar instead of the browser's date fields (which read
 * 10/12/2026 and mean the 10th or October depending on the computer). Click a first day, then a last day; days
 * after today are off. Posts `from` and `to` ("YYYY-MM-DD") with the menu's GET form.
 */
export function RangeCalendar({ first, last, today }: { first: string; last: string; today: string }) {
  const [picked, setPicked] = useState<Picking>({ from: first, to: last });
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState(() => ({ year: Number(last.slice(0, 4)), month: Number(last.slice(5, 7)) }));
  const atToday = `${view.year}-${String(view.month).padStart(2, "0")}` >= today.slice(0, 7);
  const ready = picked.to !== null;

  return (
    <div>
      <input type="hidden" name="from" value={picked.from} />
      <input type="hidden" name="to" value={picked.to ?? picked.from} />
      <div className="flex items-center justify-between px-1">
        <button type="button" className="icon-btn size-7 rounded-lg text-muted [&>svg]:size-3.5" aria-label="Previous month" onClick={() => setView(shiftMonth(view.year, view.month, -1))}>
          <ArrowLeftIcon />
        </button>
        <span className="text-[0.8125rem] font-medium" aria-live="polite">
          {monthTitle(view.year, view.month)}
        </span>
        <button
          type="button"
          className="icon-btn size-7 rounded-lg text-muted disabled:opacity-30 [&>svg]:size-3.5"
          aria-label="Next month"
          disabled={atToday}
          onClick={() => setView(shiftMonth(view.year, view.month, 1))}
        >
          <ArrowRightIcon />
        </button>
      </div>
      <table className="mt-1 w-full table-fixed border-separate border-spacing-y-0.5 text-center text-[0.8125rem]" role="grid" aria-label={monthTitle(view.year, view.month)}>
        <thead>
          <tr>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" className="pb-1 text-[0.6875rem] font-medium text-muted">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody onPointerLeave={() => setHover(null)}>
          {monthGrid(view.year, view.month).map((week) => (
            <tr key={week[0]!.iso}>
              {week.map((d) => {
                const future = d.iso > today;
                const inside = inPicked(picked, d.iso, hover);
                const edge = d.iso === picked.from || d.iso === picked.to;
                const isToday = d.iso === today;
                return (
                  <td key={d.iso} className={`p-0 ${inside && !edge ? "bg-accent/12" : ""} ${inside && d.iso === picked.from ? "rounded-l-lg bg-accent/12" : ""} ${inside && (d.iso === (picked.to ?? hover) || (picked.to === null && hover === null)) ? "rounded-r-lg" : ""}`}>
                    <button
                      type="button"
                      disabled={future}
                      aria-pressed={edge}
                      aria-label={d.iso}
                      onPointerEnter={() => !future && setHover(d.iso)}
                      onClick={() => setPicked(pickDay(picked, d.iso))}
                      className={`tabular h-8 w-full rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                        edge ? "bg-accent font-semibold text-white" : d.inMonth ? "hover:bg-[var(--nav-hover)]" : "text-muted/60 hover:bg-[var(--nav-hover)]"
                      } ${isToday && !edge ? "font-semibold text-accent" : ""}`}
                    >
                      {d.day}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex items-center justify-between gap-2 px-1">
        <span className="tabular text-xs text-muted">{ready ? pickedLabel(picked) : "Pick the last day"}</span>
        <button type="submit" disabled={!ready} className="btn btn-sm">
          Apply
        </button>
      </div>
    </div>
  );
}
