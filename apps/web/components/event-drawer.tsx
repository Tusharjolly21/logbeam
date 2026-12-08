import Link from "next/link";
import type { ReactNode } from "react";
import { eventLabel } from "@/lib/dashboard/auto-events";
import { dimensionLabel } from "@/lib/dashboard/labels";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { bucketLabel, bucketTitle, formatCount, formatDateTime } from "@/lib/format";
import { visitorLabel } from "@/lib/journeys/label";
import type { Interval } from "@/lib/range";
import type { EventDetail, EventRow } from "@/lib/stats/types";
import { BarList } from "./bar-list";
import { dimensionMark } from "./dimension-mark";
import { Drawer } from "./drawer";
import { VisitorAvatar } from "./visitor-avatar";
import { BoltIcon, ChartIcon, ClockIcon, DownloadIcon, ExternalIcon, FileIcon, GlobeIcon, LinkIcon, MonitorIcon } from "./icons";
import { SectionTitle } from "./section-title";

const toBars = (rows: EventRow[]) => rows.map((r) => ({ key: r.key, visitors: r.visitors, count: r.events }));

function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-4">
      <SectionTitle as="h3" size="sm" icon={icon}>
        {title}
      </SectionTitle>
      {children}
    </section>
  );
}

/** Events per bucket as small bars, with the first and last bucket labelled. Each bar has its count as a tooltip. */
function MiniBars({ series, interval, timeZone }: { series: EventDetail["series"]; interval: Interval; timeZone: string }) {
  const max = Math.max(1, ...series.map((p) => p.events));
  return (
    <div className="mt-3">
      <div className="flex h-20 items-end gap-[2px]" role="img" aria-label="Events over time">
        {series.map((p) => (
          <div key={p.t} title={`${bucketTitle(p.t, interval, timeZone)}: ${formatCount(p.events)}`} className="flex h-full min-w-0 flex-1 items-end">
            <div className="w-full rounded-sm" style={{ height: `${p.events ? Math.max(4, (p.events / max) * 100) : 2}%`, background: p.events ? "var(--tone-green)" : "var(--border)" }} />
          </div>
        ))}
      </div>
      {series.length > 1 && (
        <div className="mt-1 flex justify-between text-[11px] text-muted">
          <span>{bucketLabel(series[0]!.t, interval, timeZone)}</span>
          <span>{bucketLabel(series.at(-1)!.t, interval, timeZone)}</span>
        </div>
      )}
    </div>
  );
}

function PropChips({ props }: { props: Record<string, unknown> }) {
  const entries = Object.entries(props).slice(0, 4);
  if (entries.length === 0) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {entries.map(([k, v]) => (
        <span key={k} className="chip max-w-full">
          <span className="text-muted">{k}</span>
          <span className="truncate text-ink">{typeof v === "string" ? v : JSON.stringify(v)}</span>
        </span>
      ))}
    </span>
  );
}

/** One custom event in the drawer (`?event_detail=`): how often, where, from where, by whom, and the latest ones. */
export function EventDrawer({
  name,
  detail,
  interval,
  closeHref,
  propertiesHref,
  visitorHref,
  timeZone,
}: {
  name: string;
  detail: EventDetail;
  interval: Interval;
  closeHref: string;
  /** Opens the overview's property breakdown for this event. */
  propertiesHref: string;
  visitorHref: (visitorId: string) => string;
  timeZone: string;
}) {
  const remote = remoteIconsEnabled();
  return (
    <Drawer
      label="Event"
      closeHref={closeHref}
      header={
        <>
          <SectionTitle icon={name === "file_download" ? <DownloadIcon /> : name === "outbound_click" ? <ExternalIcon /> : <BoltIcon />} tone="green" className="[&>span]:truncate">
            {eventLabel(name) ?? name}
          </SectionTitle>
          <p className="text-xs text-muted">
            {formatCount(detail.events)} {detail.events === 1 ? "event" : "events"} · {formatCount(detail.visitors)} {detail.visitors === 1 ? "visitor" : "visitors"}
          </p>
        </>
      }
    >
      <Section title="Over time" icon={<ChartIcon />}>
        <MiniBars series={detail.series} interval={interval} timeZone={timeZone} />
      </Section>
      <Section title="Pages" icon={<FileIcon />}>
        <BarList rows={toBars(detail.pages)} keyLabel="Page" emptyLabel="(unknown)" countLabel="Events" tone="green" />
      </Section>
      <Section title="Sources" icon={<LinkIcon />}>
        <p className="mt-1 text-xs text-muted">Where the visits with this event came from: each visit counts once, under the source of its first page view.</p>
        <BarList rows={toBars(detail.sources)} keyLabel="Source" emptyLabel="Direct / none" countLabel="Events" tone="red" mark={(k) => dimensionMark("source", k, { remote })} />
      </Section>
      {/* Full width, like the lists above: side by side, two number columns leave no room for the names. */}
      <Section title="Devices" icon={<MonitorIcon />}>
        <BarList rows={toBars(detail.devices)} keyLabel="Device" emptyLabel="(unknown)" countLabel="Events" tone="purple" label={(k) => dimensionLabel("device", k)} mark={(k) => dimensionMark("device", k, { remote })} />
      </Section>
      <Section title="Countries" icon={<GlobeIcon />}>
        <BarList rows={toBars(detail.countries)} keyLabel="Country" emptyLabel="(unknown)" countLabel="Events" tone="teal" label={(k) => dimensionLabel("country", k)} />
      </Section>
      <Section title="Recent" icon={<ClockIcon />}>
        {detail.recent.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">None in this period</p>
        ) : (
          <ol className="mt-2 divide-y divide-line">
            {detail.recent.map((e) => {
              const label = visitorLabel(e.visitorId);
              return (
                <li key={e.id} className="flex items-start gap-3 py-2.5">
                  <VisitorAvatar label={label} size={28} />
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <Link href={visitorHref(e.visitorId)} className="font-medium hover:underline">
                        {label}
                      </Link>
                      <span className="text-xs text-muted">{formatDateTime(e.ts, timeZone)}</span>
                    </div>
                    <p className="truncate text-xs text-muted">on {e.path || "(unknown page)"}</p>
                    <PropChips props={e.props} />
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Section>
      <Link href={propertiesHref} scroll={false} className="inline-flex text-sm font-medium text-accent hover:underline">
        Break down by property →
      </Link>
    </Drawer>
  );
}
