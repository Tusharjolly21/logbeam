import type { ReactNode } from "react";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { formatCount, formatDateTime, formatGap, formatSpan, formatTime } from "@/lib/format";
import type { Journey, JourneyStep, JourneyVisit } from "@/lib/journeys/types";
import { gapBetween, longestStay, sinceFirstVisit, stayRatio } from "@/lib/journeys/view";
import { pageUrl } from "@/lib/dashboard/page-url";
import { pageLabel } from "@/lib/journeys/page-label";
import { IconTile } from "./icon-tile";
import { PageOpenLink } from "./page-open-link";
import { CalendarIcon, ClockIcon, CodeIcon, CoinIcon, CursorIcon, EnterIcon, GlobeIcon, MonitorIcon, PinIcon, TargetIcon } from "./icons";
import { WorldMap } from "./world-map";
import { ZoneTag } from "./viewer-clock";
import { SourceMark } from "./source-mark";
import { TechMarks } from "./tech-marks";

/** Three numbers, each in its own small white tile. */
function Totals({ journey }: { journey: Journey }) {
  const items = [
    { value: journey.pagesBefore, label: journey.purchase ? "Pages before buying" : "Pages" },
    { value: journey.visitCount, label: journey.visitCount === 1 ? "Visit" : "Visits" },
    { value: journey.stepCount, label: journey.stepCount === 1 ? "Step" : "Steps" },
  ];
  return (
    <dl className="grid grid-cols-3 gap-2">
      {items.map((i) => (
        <div key={i.label} className="card px-3.5 py-3">
          <dd className="tabular font-display text-[1.6rem] font-semibold leading-tight tracking-tight">{formatCount(i.value)}</dd>
          <dt className="mt-0.5 text-xs text-muted">{i.label}</dt>
        </div>
      ))}
    </dl>
  );
}

function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <span className="mt-px flex size-6 shrink-0 items-center justify-center text-muted">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="mt-0.5 break-words text-sm font-medium">{children}</dd>
      </div>
    </div>
  );
}

/** Where the visitor came from, what they use, what they bought and which goals they reached. */
function Facts({ journey, timeZone, siteDomain }: { journey: Journey; timeZone: string; siteDomain?: string }) {
  const bought = journey.purchase;
  const flag = countryFlag(journey.country);
  // Countries they came from before the current one (VPN or travel), latest first.
  const earlier = journey.countries.filter((c) => c !== journey.country);
  const system = journey.browser || journey.os;
  return (
    <dl className="card divide-y divide-line">
      <Fact icon={<GlobeIcon />} label="Came from">
        <span className="flex min-w-0 items-center gap-1.5">
          {journey.cameFrom && <SourceMark referrer={journey.cameFrom} />}
          <span className="min-w-0 break-words">{journey.cameFrom || "Direct"}</span>
        </span>
      </Fact>
      <Fact icon={<EnterIcon />} label="Landed on">
        <span className="group inline-flex max-w-full items-center gap-1">
          <span className="min-w-0 break-all">{journey.landedOn || "No page view"}</span>
          {siteDomain && journey.landedOn && <PageOpenLink url={pageUrl(siteDomain, journey.landedOn)} label={pageLabel(journey.landedOn)} />}
        </span>
      </Fact>
      {bought && (
        <Fact icon={<CoinIcon />} label="Purchased">
          {bought.amount}
          <span className="ml-1.5 font-normal text-muted">on {bought.path || "/"}</span>
        </Fact>
      )}
      {journey.goals.length > 0 && (
        <Fact icon={<TargetIcon />} label={journey.goals.length === 1 ? "Goal reached" : "Goals reached"}>
          <ul className="space-y-1.5">
            {journey.goals.map((g) => (
              <li key={g.goal}>
                {g.goal}
                <span className="block text-xs font-normal text-muted">{sinceFirstVisit(g.afterFirstSeenSeconds)}</span>
              </li>
            ))}
          </ul>
        </Fact>
      )}
      <Fact icon={<MonitorIcon />} label="Using">
        {system || journey.device ? <TechMarks browser={journey.browser} os={journey.os} device={journey.device} labels /> : "Unknown browser"}
      </Fact>
      {journey.country && (
        <Fact icon={<PinIcon />} label="Located in">
          {flag} {countryName(journey.country)}
          {earlier.length > 0 && (
            <span className="mt-0.5 block text-xs font-normal text-muted">
              Before that: {earlier.map((c) => [countryFlag(c), countryName(c)].filter(Boolean).join(" ")).join(", ")}
            </span>
          )}
          <WorldMap
            pin={journey.country}
            values={journey.countries.map((country) => ({ country, value: 1 }))}
            unit="visitor"
            label={`World map with a pin on ${countryName(journey.country)}${earlier.length > 0 ? `, also marking ${earlier.map(countryName).join(", ")}` : ""}`}
            className="mt-2.5 w-60 max-w-full"
          />
        </Fact>
      )}
      <Fact icon={<CalendarIcon />} label="First seen">
        {formatDateTime(journey.firstSeen, timeZone)}
        <ZoneTag at={journey.firstSeen} className="text-sm font-normal" />
      </Fact>
      {bought && (
        <Fact icon={<ClockIcon />} label="Time to purchase">
          {sinceFirstVisit(bought.afterFirstSeenSeconds)}
        </Fact>
      )}
    </dl>
  );
}

/** Key and value of one event property. Long values are cut, the full text is the tooltip. */
function PropChip({ name, value }: { name: string; value: unknown }) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return (
    <span className="inline-flex max-w-full items-baseline gap-1.5 rounded-md border border-line bg-surface-0 px-2 py-0.5 text-xs" title={`${name}: ${text}`}>
      <span className="text-muted">{name}</span>
      <span className="truncate font-medium">{text}</span>
    </span>
  );
}

const VISIBLE_PROPS = 4;

function Props({ props }: { props: Record<string, unknown> }) {
  const entries = Object.entries(props);
  if (entries.length === 0) return null;
  const rest = entries.slice(VISIBLE_PROPS);
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {entries.slice(0, VISIBLE_PROPS).map(([k, v]) => (
        <PropChip key={k} name={k} value={v} />
      ))}
      {rest.length > 0 && (
        <details className="contents">
          <summary className="cursor-pointer list-none rounded-md border border-dashed border-line px-2 py-0.5 text-xs text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
            +{rest.length} more
          </summary>
          {rest.map(([k, v]) => (
            <PropChip key={k} name={k} value={v} />
          ))}
        </details>
      )}
    </div>
  );
}

function Node({ step }: { step: JourneyStep }) {
  if (step.purchase)
    return (
      <span className="flex size-7 items-center justify-center rounded-full bg-accent text-white shadow-[0_0_0_4px_var(--accent-wash)]">
        <CoinIcon width={14} height={14} />
      </span>
    );
  if (step.goal)
    return (
      <span className="flex size-7 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-accent">
        <TargetIcon width={14} height={14} />
      </span>
    );
  if (step.kind === "event")
    return (
      <span className="flex size-7 items-center justify-center rounded-full border border-good/30 bg-good/10 text-good">
        <CodeIcon width={14} height={14} />
      </span>
    );
  return (
    <span className="flex size-7 items-center justify-center rounded-full border border-line bg-surface-1 text-muted">
      <CursorIcon width={13} height={13} />
    </span>
  );
}

/** The sentence of one step: what they did, in plain words. */
function StepText({ step, first }: { step: JourneyStep; first: boolean }) {
  const path = step.path || "/";
  if (step.purchase)
    return (
      <span className="font-medium">
        Purchased <span className="text-accent">{step.purchase.amount}</span>
        <span className="font-normal text-muted"> on {path}</span>
      </span>
    );
  if (step.goal)
    return (
      <>
        <span className="text-muted">Reached goal</span> <span className="font-medium">{step.goal}</span>
        <span className="text-muted"> on {path}</span>
      </>
    );
  if (step.kind === "event")
    return (
      <>
        <span className="text-muted">Triggered</span> <span className="rounded bg-good/10 px-1.5 py-0.5 text-[13px] font-medium text-good">{step.name}</span>
        <span className="text-muted"> on {path}</span>
      </>
    );
  return (
    <>
      <span className="text-muted">{first ? "Landed on" : "Went to"}</span> <span className="break-all font-medium">{path}</span>
    </>
  );
}

function Step({ step, longest, timeZone, first, siteDomain }: { step: JourneyStep; longest: number; timeZone: string; first: boolean; siteDomain?: string }) {
  const isEvent = step.kind === "event";
  const path = step.path || "/";
  return (
    <li className="group relative flex gap-3">
      <div className="relative z-10 pt-2.5">
        <Node step={step} />
      </div>
      <div className={`min-w-0 flex-1 rounded-lg px-3 py-2.5 ${step.purchase ? "bg-accent/10 ring-1 ring-accent/25" : ""}`}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 text-sm">
            <StepText step={step} first={first} />
            {siteDomain && <PageOpenLink url={pageUrl(siteDomain, path)} label={pageLabel(path)} className="ml-1 align-[-0.2em]" />}
          </p>
          <time dateTime={step.ts} className="tabular shrink-0 text-xs text-muted">
            {formatTime(step.ts, timeZone)}
          </time>
        </div>
        {!isEvent && step.stayedSeconds !== null && (
          <div className="mt-1.5 flex items-center gap-2" title={`Stayed ${formatSpan(step.stayedSeconds)}`}>
            <span className="h-1 flex-1 max-w-48 overflow-hidden rounded-full bg-surface-0">
              <span className="block h-full rounded-full bg-accent/50" style={{ width: `${stayRatio(step.stayedSeconds, longest) * 100}%` }} />
            </span>
            <span className="tabular text-xs text-muted">{formatSpan(step.stayedSeconds)}</span>
          </div>
        )}
        {isEvent && <Props props={step.props} />}
      </div>
    </li>
  );
}

/** One visit as a timeline of its steps. Also the body of the session drawer. */
export function Visit({ visit, longest, timeZone, siteDomain }: { visit: JourneyVisit; longest: number; timeZone: string; /** Adds an icon after each step's page that opens it on the site. */ siteDomain?: string }) {
  return (
    <section className="card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2.5">
          <IconTile size="sm">
            <GlobeIcon />
          </IconTile>
          <div>
            <h3 className="font-display text-[0.9375rem] font-semibold tracking-tight">Visit on {formatDateTime(visit.start, timeZone)}
              <ZoneTag at={visit.start} className="font-sans text-xs font-normal" />
            </h3>
            <p className="text-xs text-muted">{visit.fromCheckout ? "Came back from checkout" : `Came from ${visit.referrer || "direct"}`}</p>
          </div>
        </div>
        <span className="rounded-full bg-surface-0 px-2.5 py-1 text-xs text-muted">
          {visit.steps.length} {visit.steps.length === 1 ? "step" : "steps"} · {formatSpan(visit.durationSeconds)}
        </span>
      </header>
      <ol className="relative space-y-0.5 p-2 before:absolute before:bottom-6 before:left-[22px] before:top-6 before:w-px before:bg-line">
        {visit.steps.map((s, i) => (
          <Step key={s.id} step={s} longest={longest} timeZone={timeZone} first={i === 0} siteDomain={siteDomain} />
        ))}
      </ol>
    </section>
  );
}

function Gap({ seconds }: { seconds: number }) {
  return (
    <div className="flex items-center gap-3 px-2 text-xs text-muted" role="separator">
      <span className="h-px flex-1 bg-line" />
      {formatGap(seconds)}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/**
 * The whole journey: a summary that stays in view on the left, visits in time order on the right. `timeZone` is
 * the viewer's clock (lib/viewer-clock); every time is shown in it, and each visit names it beside its start.
 */
export function JourneyView({ journey, lookbackDays, timeZone = "UTC", siteDomain }: { journey: Journey; lookbackDays: number; timeZone?: string; /** Adds an icon after each page that opens it on the site. */ siteDomain?: string }) {
  const longest = longestStay(journey);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[21rem_minmax(0,1fr)]">
      <aside className="space-y-3 lg:sticky lg:top-6">
        <Totals journey={journey} />
        <Facts journey={journey} timeZone={timeZone} siteDomain={siteDomain} />
        <p className="px-1 text-xs leading-relaxed text-muted">
          Everything they did in the {lookbackDays} days {journey.purchase ? "up to this purchase" : "up to now"}. The bar under a page shows how long they stayed before their next step.
        </p>
      </aside>
      <div className="space-y-3">
        {journey.visits.map((v, i) => (
          <div key={v.start} className="space-y-3">
            {i > 0 && <Gap seconds={gapBetween(journey.visits[i - 1]!, v)} />}
            <Visit visit={v} longest={longest} timeZone={timeZone} siteDomain={siteDomain} />
          </div>
        ))}
      </div>
    </div>
  );
}
