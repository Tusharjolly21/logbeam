import Link from "next/link";
import { BrandMark } from "@/components/brand-chip";
import { ServerIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { getCurrentWorkspace } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { getSiteForPage } from "@/lib/sites";
import { siteWarehouse } from "@/lib/warehouse";
import { toExportView } from "@/lib/warehouse/view";
import { ExportPanel, type ExportPanelView } from "./export-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Warehouse export · LogBeam" };

const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function WarehousePage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const service = siteWarehouse();
  const row = await service.get(site.id);
  const view: ExportPanelView | null = row
    ? (() => {
        const v = toExportView(row);
        return { ...v, lastDayLabel: v.lastExportedDay ? dayLabel(v.lastExportedDay) : null, lastRunLabel: v.lastRunAt ? formatDateTime(v.lastRunAt, site.timezone ?? "UTC") : null };
      })()
    : null;

  return (
    <div className="max-w-3xl space-y-5">
      <Link href={`/dashboard/${site.id}/settings`} className="text-sm text-muted hover:text-ink">
        ← Site settings
      </Link>

      <section className="card p-5 sm:p-6">
        <SectionTitle icon={<ServerIcon />} tone="blue">Warehouse export</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Every night, each event of {site.domain} from the day before is written to your own bucket as one file per day, laid out as <code className="text-ink">site=…/date=…</code> folders that BigQuery, Snowflake, Athena and DuckDB read as partitions. Events go straight from LogBeam&apos;s database to the bucket. A new export catches up on the last 7 days.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
          <span className="chip"><BrandMark id="cloudflare" size={13} />Cloudflare R2</span>
          <span className="chip"><BrandMark id="amazons3" size={13} />Amazon S3</span>
          <span className="chip"><BrandMark id="googlecloud" size={13} />Google Cloud Storage</span>
        </div>
        <ExportPanel siteId={site.id} view={view} canEdit={canEdit} ready={service.ready} />
      </section>

      <p className="px-1 text-xs leading-relaxed text-muted">
        Scripts can set the export up too, with an access token that can make changes: <code className="text-ink">GET</code> and <code className="text-ink">POST /api/v1/exports</code>. Tokens cannot stop it.
      </p>
    </div>
  );
}
