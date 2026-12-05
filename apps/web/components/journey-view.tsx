import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { formatCount, formatDateTime, formatSpan, formatTime } from "@/lib/format";
import type { Journey, JourneyStep, JourneyVisit } from "@/lib/journeys/types";

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface-1 px-4 py-3">
      <div className="tabular text-xl font-semibold">{formatCount(value)}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li className="flex items-baseline gap-2 border-t border-line py-2.5 first:border-t-0">
      <span className="w-24 shrink-0 text-muted">{label}</span>
      <span className="min-w-0 break-words font-medium">{children}</span>
    </li>
  );
}

/** What the visitor is: where they came from, what they use, how long they took to convert. */
function Facts({ journey }: { journey: Journey }) {
  const c = journey.conversion;
  const flag = countryFlag(journey.country);
  const client = [journey.browser && journey.os ? `${journey.browser} on ${journey.os}` : journey.browser || journey.os, journey.device && `(${journey.device})`].filter(Boolean).join(" ");
  return (
    <ul className="rounded-lg border border-line bg-surface-1 px-4 text-sm">
      <Fact label="Came from">{journey.cameFrom || "Direct"}</Fact>
      <Fact label="Landed on">{journey.landedOn || "–"}</Fact>
      {c && <Fact label="Converted on">{c.path || "–"}{c.goal && <span className="ml-1 font-normal text-muted">({c.goal})</span>}</Fact>}
      <Fact label="Using">
        {client || "–"}
        {journey.country && <> in {flag} {countryName(journey.country)}</>}
      </Fact>
      <Fact label="First seen">{formatDateTime(journey.firstSeen)}</Fact>
      {c && <Fact label="Converted">{c.afterFirstSeenSeconds < 1 ? "on their first page view" : `${formatSpan(c.afterFirstSeenSeconds)} after first visit`}</Fact>}
    </ul>
  );
}

function Properties({ props }: { props: Record<string, unknown> }) {
  const entries = Object.entries(props);
  if (entries.length === 0) return null;
  return (
    <details className="mt-1 text-xs">
      <summary className="cursor-pointer text-muted">
        {entries.length} {entries.length === 1 ? "property" : "properties"}
      </summary>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {entries.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="break-all">{typeof v === "string" ? v : JSON.stringify(v)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function Step({ step }: { step: JourneyStep }) {
  const isEvent = step.kind === "event";
  return (
    <li className={`rounded-md px-3 py-2 ${step.conversion ? "border border-accent/40 bg-accent/10" : ""}`}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>
          {isEvent ? (
            <>
              <span className="text-muted">Triggered</span> <span className="font-medium text-good">{step.name}</span> <span className="text-muted">on</span> {step.path || "/"}
            </>
          ) : (
            <>
              <span className="text-muted">Viewed</span> <span className="font-medium">{step.path || "/"}</span>
            </>
          )}
          {step.conversion && <span className="ml-2 rounded bg-accent px-1.5 py-0.5 text-xs font-medium text-white">Conversion</span>}
        </span>
        <span className="tabular shrink-0 text-xs text-muted">{formatTime(step.ts)}</span>
      </div>
      {!isEvent && step.stayedSeconds !== null && <div className="text-xs text-muted">Stayed {formatSpan(step.stayedSeconds)}</div>}
      {isEvent && <Properties props={step.props} />}
    </li>
  );
}

function Visit({ visit }: { visit: JourneyVisit }) {
  return (
    <section className="rounded-lg border border-line bg-surface-1">
      <header className="border-b border-line px-4 py-3 text-sm">
        <div className="font-medium">Visit on {formatDateTime(visit.start)}</div>
        <div className="text-xs text-muted">
          Came from {visit.referrer || "direct"} · stayed {formatSpan(visit.durationSeconds)}
        </div>
      </header>
      <ol className="space-y-0.5 p-2">
        {visit.steps.map((s) => (
          <Step key={s.id} step={s} />
        ))}
      </ol>
    </section>
  );
}

/** The whole journey: summary on the left, a timeline of visits and steps on the right. */
export function JourneyView({ journey, lookbackDays }: { journey: Journey; lookbackDays: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,20rem)_1fr]">
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <Stat value={journey.pagesBefore} label={journey.conversion ? "Pages before" : "Pages"} />
          <Stat value={journey.visitCount} label={journey.visitCount === 1 ? "Visit" : "Visits"} />
          <Stat value={journey.stepCount} label="Steps" />
        </div>
        <Facts journey={journey} />
        <p className="px-1 text-xs text-muted">
          Everything they did in the {lookbackDays} days {journey.conversion ? "up to this conversion" : "up to now"}. Time on a page is the gap until their next step. Times are UTC.
        </p>
      </div>
      <div className="space-y-3">
        {[...journey.visits].reverse().map((v) => (
          <Visit key={v.start} visit={v} />
        ))}
      </div>
    </div>
  );
}
