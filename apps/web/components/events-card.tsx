import Link from "next/link";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import type { EventsReport } from "@/lib/dashboard/events";
import type { EventRow } from "@/lib/stats";
import { BarList } from "./bar-list";
import { Card } from "./card";
import { BoltIcon, TagIcon } from "./icons";

const toBars = (rows: EventRow[]) => rows.map((r) => ({ key: r.key, visitors: r.visitors, count: r.events }));

/** Custom events by name; clicking a name opens its drawer, which links to the property breakdown. */
export function EventsCard({ report, params, basePath }: { report: EventsReport; params: SearchParams; basePath: string }) {
  if (report.kind === "names") {
    return (
      <Card title="Custom events" icon={<BoltIcon />} tone="green">
        <BarList
          rows={toBars(report.rows)}
          keyLabel="Event"
          emptyLabel="(unnamed)"
          countLabel="Events"
          countIcon={<BoltIcon />}
          tone="green"
          href={(key) => hrefWith(basePath, params, { event_detail: key })}
        />
      </Card>
    );
  }

  const tabs = report.keys.map((k) => ({
    label: k,
    href: hrefWith(basePath, params, { prop: k === report.keys[0] ? null : k }),
    active: k === report.prop,
  }));
  return (
    <Card title={`Custom events / ${report.name}`} tabs={tabs.length > 1 ? tabs : []} icon={<TagIcon />} tone="green">
      <Link href={hrefWith(basePath, params, { event: null, prop: null })} scroll={false} className="mt-1 inline-block text-xs text-muted hover:text-ink">
        ← All events
      </Link>
      {report.prop === null ? (
        <p className="py-10 text-center text-sm text-muted">No properties sent with this event in this period</p>
      ) : (
        <BarList rows={toBars(report.rows)} keyLabel={report.prop} emptyLabel="(not set)" countLabel="Events" countIcon={<BoltIcon />} tone="green" />
      )}
    </Card>
  );
}
