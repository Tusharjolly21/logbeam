import { Notice } from "@/components/card";
import { CodeIcon, ServerIcon } from "@/components/icons";
import { LogoStack } from "@/components/settings/logo-stack";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow } from "@/components/settings/settings-ui";
import { getCurrentWorkspace } from "@/lib/auth";
import { formatZonedDateTime } from "@/lib/format";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { siteWarehouse } from "@/lib/warehouse";
import { toExportView } from "@/lib/warehouse/view";
import { ExportRows, type ExportPanelView } from "./export-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Warehouse export · LogBeam" };

/** The storage a site can export to, shown as the page's logos. */
const STORAGE_MARKS = [
  { name: "Cloudflare R2", mark: "cloudflare" },
  { name: "Amazon S3", mark: "amazons3" },
  { name: "Google Cloud Storage", mark: "googlecloud" },
] as const;

const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Warehouse export: pick a storage and connect a bucket, or see what the nightly export has written. */
export default async function WarehousePage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const clock = await viewerClock(site.timezone);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const service = siteWarehouse();
  const row = await service.get(site.id);
  const view: ExportPanelView | null = row
    ? (() => {
        const v = toExportView(row);
        return { ...v, lastDayLabel: v.lastExportedDay ? dayLabel(v.lastExportedDay) : null, lastRunLabel: v.lastRunAt ? formatZonedDateTime(v.lastRunAt, clock.zone) : null };
      })()
    : null;

  return (
    <div className="space-y-7 pb-4">
      <SettingsIntro icon={<ServerIcon width={18} height={18} />} title="Warehouse export" aside={<LogoStack label="Exports to" marks={STORAGE_MARKS} />}>
        Every night, the day&apos;s events of {site.domain} land in your own bucket, ready for BigQuery, Snowflake, Athena or DuckDB.
      </SettingsIntro>

      <SettingsGroup
        title={view ? "Exporting to" : "Export to"}
        hint={view ? undefined : "Pick where the files go"}
        footer={
          <>
            One file per day, in <code className="font-mono text-ink">site=…/date=…</code> folders that warehouses read as partitions. A new export catches up on the last 7 days.
          </>
        }
      >
        {service.ready ? (
          <ExportRows siteId={site.id} view={view} canEdit={canEdit} />
        ) : (
          <div className="p-4">
            <Notice tone="info">Warehouse export is not set up on this server. It needs LOGBEAM_SECRETS_KEY to keep the bucket keys sealed.</Notice>
          </div>
        )}
      </SettingsGroup>

      <SettingsGroup title="For developers">
        <SettingsRow
          icon={<RowTile><CodeIcon width={16} height={16} /></RowTile>}
          title="Set it up from a script"
          hint={
            <>
              <code className="font-mono text-ink">GET</code> and <code className="font-mono text-ink">POST /api/v1/exports</code> with an access token that can make changes. Tokens cannot stop it.
            </>
          }
        />
      </SettingsGroup>
    </div>
  );
}
