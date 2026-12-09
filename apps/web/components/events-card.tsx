import Link from "next/link";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import type { EventsReport } from "@/lib/dashboard/events";
import type { EventRow } from "@/lib/stats";
import { BarList } from "./bar-list";
import { CodeBlock } from "./code-block";
import { SetupSteps } from "./install/setup-steps";
import { TRACK_CALL } from "@/lib/install/feature-prompts";
import { Card } from "./card";
import { eventLabel, isAutoEvent, type AutoEvent } from "@/lib/dashboard/auto-events";
import { BoltIcon, DownloadIcon, ExternalIcon, TagIcon } from "./icons";
import { IconTile } from "./icon-tile";
import type { ReactNode } from "react";

const AUTO_ICON: Record<AutoEvent, ReactNode> = { outbound_click: <ExternalIcon />, file_download: <DownloadIcon /> };

/** Icon of an event the script records on its own; other events have none. */
const eventMark = (name: string) =>
  isAutoEvent(name) ? (
    <IconTile tone="green" size="sm" className="!size-5 !rounded-md [&>svg]:!size-3">
      {AUTO_ICON[name]}
    </IconTile>
  ) : null;

const toBars = (rows: EventRow[]) => rows.map((r) => ({ key: r.key, visitors: r.visitors, count: r.events }));

/** Custom events by name; clicking a name opens its drawer, which links to the property breakdown. */
export function EventsCard({ report, params, basePath, setupPrompt }: { report: EventsReport; params: SearchParams; basePath: string; setupPrompt?: string }) {
  if (report.kind === "names") {
    return (
      <Card title="Custom events" icon={<BoltIcon />} tone="green">
        {report.rows.length === 0 && setupPrompt ? (
          <SetupSteps
            compact
            icon={<BoltIcon />}
            title="No custom events in this period"
            prompt={setupPrompt}
            promptHint="It finds your key actions, like sign-ups and checkouts, and tracks each one."
            byHand={<CodeBlock label="Where the action succeeds" text={TRACK_CALL} />}
          >
            Count sign-ups, checkouts and button clicks, then turn them into goals.
          </SetupSteps>
        ) : (
          <BarList
            rows={toBars(report.rows)}
            keyLabel="Event"
            emptyLabel="(unnamed)"
            countLabel="Events"
            countIcon={<BoltIcon />}
            tone="green"
            label={eventLabel}
            mark={eventMark}
            href={(key) => hrefWith(basePath, params, { event_detail: key })}
          />
        )}
      </Card>
    );
  }

  const tabs = report.keys.map((k) => ({
    label: k,
    href: hrefWith(basePath, params, { prop: k === report.keys[0] ? null : k }),
    active: k === report.prop,
  }));
  return (
    <Card title={`Custom events / ${eventLabel(report.name) ?? report.name}`} tabs={tabs.length > 1 ? tabs : []} icon={<TagIcon />} tone="green">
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
