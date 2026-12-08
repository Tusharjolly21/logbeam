import type { ReactNode } from "react";
import { dimensionLabel } from "@/lib/dashboard/labels";
import { bucketLabel, formatCount, formatMoney } from "@/lib/format";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { PLATFORM_INFO } from "@/lib/launches/platforms";
import type { LaunchRoom } from "@/lib/launches/room";
import type { Launch } from "@/lib/launches/types";
import type { Row } from "@/lib/stats/types";
import type { Dimension } from "@/lib/stats/dimensions";
import { BarList } from "../bar-list";
import { Card } from "../card";
import { dimensionMark } from "../dimension-mark";
import { ArrowUpIcon, CoinIcon, EnterIcon, FileIcon, GlobeIcon, LinkIcon, MonitorIcon, PeopleIcon, PulseIcon, TargetIcon } from "../icons";
import { LaunchChart } from "./launch-chart";
import { LaunchNumbers, type LaunchNumber } from "./launch-numbers";
import { PlatformMark } from "./platform-mark";

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}% of visitors` : undefined);

/** The headline tiles: visitors, the platform's share, the pace against a normal week and sign-ups (or revenue). */
export function launchNumbers(launch: Pick<Launch, "platform">, room: LaunchRoom, timeZone: string): LaunchNumber[] {
  const info = PLATFORM_INFO[launch.platform];
  const items: LaunchNumber[] = [
    { key: "visitors", label: "Visitors", icon: <PeopleIcon />, value: room.visitors, kind: "count", note: room.peak ? `Peak ${bucketLabel(room.peak.t, "hour", timeZone)}, ${formatCount(room.peak.visitors)} in the hour` : undefined, hero: true },
    launch.platform === "other"
      ? { key: "pageviews", label: "Pageviews", icon: <FileIcon />, value: room.pageviews, kind: "count", note: room.visitors > 0 ? `${(room.pageviews / room.visitors).toFixed(1)} per visitor` : undefined }
      : { key: "platform", label: `From ${info.name}`, icon: <PlatformMark platform={launch.platform} size={13} className="!rounded-[4px] !border-0 !bg-transparent !shadow-none" />, value: room.platformVisitors, kind: "count", note: pct(room.platformVisitors, room.visitors) },
    {
      key: "pace",
      label: "Pace",
      icon: <ArrowUpIcon />,
      value: room.lift ?? 0,
      kind: "times",
      note: room.lift === null ? "Needs a week of history" : `vs ${room.baselinePerHour >= 10 ? formatCount(Math.round(room.baselinePerHour)) : room.baselinePerHour.toFixed(1)} visitors an hour normally`,
    },
  ];
  if (room.signups) items.push({ key: "signups", label: room.signups.name, icon: <TargetIcon />, value: room.signups.visitors, kind: "count", note: room.visitors > 0 ? `${((room.signups.visitors / room.visitors) * 100).toFixed(1)}% of visitors` : undefined });
  else if (room.revenue) items.push({ key: "revenue", label: "Revenue", icon: <CoinIcon />, value: room.revenue.netCents, kind: "money", currency: room.revenue.currency, note: `${formatCount(room.revenue.purchases)} purchases` });
  else items.push({ key: "pageviews", label: "Pageviews", icon: <FileIcon />, value: room.pageviews, kind: "count", note: room.visitors > 0 ? `${(room.pageviews / room.visitors).toFixed(1)} per visitor` : undefined });
  return items.filter((x, i, all) => all.findIndex((y) => y.key === x.key) === i);
}

function List({ rows, dimension, keyLabel, emptyLabel, remote, tone }: { rows: Row[]; dimension: Dimension; keyLabel: string; emptyLabel: string; remote: boolean; tone: "blue" | "red" | "teal" | "purple" }) {
  return (
    <BarList
      rows={rows.map((r) => ({ key: r.key, visitors: r.visitors, count: r.pageviews }))}
      keyLabel={keyLabel}
      emptyLabel={emptyLabel}
      label={(key) => dimensionLabel(dimension, key)}
      tone={tone}
      mark={(key) => dimensionMark(dimension, key, { remote })}
    />
  );
}

/**
 * The launch's numbers, hour-by-hour chart and where its visitors came from, landed and live. Shared by the
 * signed-in room and the public recap, so both always show the same thing.
 */
export function LaunchBody({ launch, room, timeZone, footer }: { launch: Launch; room: LaunchRoom; timeZone: string; footer?: ReactNode }) {
  const remote = remoteIconsEnabled();
  return (
    <div className="space-y-5">
      <LaunchNumbers items={launchNumbers(launch, room, timeZone)} />
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          <h2 className="flex items-center gap-2.5 font-display text-base font-semibold tracking-tight">
            <span className="flex size-7 items-center justify-center rounded-[9px] border border-accent/20 bg-accent/10 text-accent">
              <PulseIcon width={15} height={15} />
            </span>
            Visitors per hour
          </h2>
          {room.revenue && room.signups && <span className="chip">{formatMoney(room.revenue.netCents, room.revenue.currency)} revenue</span>}
        </div>
        <div className="px-2 pb-3 pt-2">
          {room.series.length > 0 ? <LaunchChart series={room.series} timeZone={timeZone} /> : <p className="px-3 py-16 text-center text-sm text-muted">The chart starts with the first hour of the launch.</p>}
        </div>
        {footer}
      </section>
      <div className="grid gap-5 md:grid-cols-2 [&>*]:min-w-0">
        <Card title="Sources" icon={<LinkIcon />} tone="red" hint="Where this launch's visitors came from.">
          <List rows={room.sources} dimension="source" keyLabel="Source" emptyLabel="Direct / none" remote={remote} tone="red" />
        </Card>
        <Card title="Landing pages" icon={<EnterIcon />} tone="blue" hint="The first page of each visit.">
          <List rows={room.landingPages} dimension="entry_page" keyLabel="Page" emptyLabel="(none)" remote={remote} tone="blue" />
        </Card>
        <Card title="Countries" icon={<GlobeIcon />} tone="teal" hint="Where in the world they were.">
          <List rows={room.countries} dimension="country" keyLabel="Country" emptyLabel="Unknown" remote={remote} tone="teal" />
        </Card>
        <Card title="Devices" icon={<MonitorIcon />} tone="purple" hint="Phone, desktop or tablet.">
          <List rows={room.devices} dimension="device" keyLabel="Device" emptyLabel="Unknown" remote={remote} tone="purple" />
        </Card>
      </div>
    </div>
  );
}
