import { heatLevel, type ActiveTimes } from "@/lib/stats/active-times";
import { Card, EmptyState } from "./card";
import { ClockIcon } from "./icons";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = Array.from({ length: 24 }, (_, h) => h);
/** Opacity of the accent colour for levels 0-4. Level 0 shows the empty cell colour. */
const LEVEL_OPACITY = [0, 0.18, 0.4, 0.65, 0.95];

function hourLabel(h: number): string {
  return h === 0 ? "12am" : h < 12 ? `${h}am` : h === 12 ? "12pm" : `${h - 12}pm`;
}

/** Weekday-by-hour heatmap of average active visitors over the last 28 days. */
export function ActiveTimesCard({ data }: { data: ActiveTimes }) {
  const busy = data.max > 0;
  return (
    <Card title="Active times" icon={<ClockIcon />} tone="blue" hint={`Last 28 days, average active visitors by weekday and hour · ${data.timeZone}`}>
      {!busy ? (
        <EmptyState icon={<ClockIcon />} title="No activity in the last 28 days">
          Busy hours show up here once visitors arrive.
        </EmptyState>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] table-fixed border-separate border-spacing-[3px] text-xs">
            <caption className="sr-only">Average active visitors by weekday and hour</caption>
            <thead>
              <tr>
                <th className="w-12" />
                {DAYS.map((d) => (
                  <th key={d} scope="col" className="pb-1 font-medium text-muted">
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {HOURS.map((h) => (
                <tr key={h}>
                  <th scope="row" className="pr-2 text-right font-normal text-muted">
                    {h % 3 === 0 ? hourLabel(h) : ""}
                  </th>
                  {DAYS.map((d, w) => {
                    const value = data.cells[w]![h] ?? null;
                    const level = heatLevel(value, data.max);
                    return (
                      <td
                        key={d}
                        title={`${d} ${hourLabel(h)}: ${value === null ? "no activity" : `${value} average active visitors`}`}
                        className="h-3.5 rounded-[5px] transition-shadow hover:shadow-[0_0_0_1.5px_var(--accent)]"
                        style={level === 0 ? { background: "var(--grid)" } : { background: `color-mix(in srgb, var(--accent) ${LEVEL_OPACITY[level]! * 100}%, transparent)` }}
                      />
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between text-xs text-muted">
        <span>
          {data.firstDay} – {data.lastDay}
        </span>
        <span className="flex items-center gap-1.5">
          Less
          {[1, 2, 3, 4].map((l) => (
            <span key={l} className="inline-block size-3 rounded-[4px]" style={{ background: `color-mix(in srgb, var(--accent) ${LEVEL_OPACITY[l]! * 100}%, transparent)` }} />
          ))}
          More
        </span>
      </div>
      <p className="mt-2 text-xs text-muted">Each visitor is counted once per date and hour. Averages include hours with no activity and the current partial hour.</p>
    </Card>
  );
}
